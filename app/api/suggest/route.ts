import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase/server';

const RATE_LIMIT_MAP = new Map<string, number[]>();

const FALLBACK_SUGGESTIONS: Record<string, string[]> = {
  jaipur: [
    'Visit Amer Fort at sunrise before the midday crowd',
    'Try Dal Baati Churma & Ghevar near Johari Bazaar',
    'Catch sunset views from Nahargarh Fort ramparts',
  ],
  pushkar: [
    'Walk around Pushkar Lake ghats at dusk for the evening aarti',
    'Rent scooters to ride up to Savitri Mata Temple ropeway',
    'Explore the main bazaar for silver jewelry and rosewater',
  ],
  udaipur: [
    'Take an evening boat ride on Lake Pichola past Jag Mandir',
    'Tour City Palace Museum in the morning light',
    'Dine at a rooftop overlooking Fateh Sagar or Pichola',
  ],
  ajmer: [
    'Visit Ajmer Sharif Dargah early morning',
    'Stroll along Ana Sagar Lake promenade at sunset',
    'Stop at Adhai Din Ka Jhonpra for Indo-Islamic architecture',
  ],
  delhi: [
    'Grab parathas or chaat in Chandni Chowk before boarding',
    'Visit Humayun’s Tomb in the late afternoon',
    'Keep 45 mins buffer for New Delhi station traffic',
  ],
};

function getStaticFallback(stopName: string): string[] {
  const lower = stopName.toLowerCase();
  for (const [key, list] of Object.entries(FALLBACK_SUGGESTIONS)) {
    if (lower.includes(key)) return list;
  }
  return [
    `Explore the historic old town or main market in ${stopName}`,
    `Try a local specialty lunch spot near ${stopName} center`,
    `Plan a sunset viewpoint or evening walk in ${stopName}`,
  ];
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { stopName?: string; tripId?: string };
    const stopName = body.stopName?.trim();
    const tripId = body.tripId;

    if (!stopName || stopName.length > 120) {
      return NextResponse.json({ error: 'Invalid stop name' }, { status: 400 });
    }

    // Simple per-IP rate limit: max 10 requests per minute
    const ip = req.headers.get('x-forwarded-for') ?? 'local';
    const now = Date.now();
    const recent = (RATE_LIMIT_MAP.get(ip) ?? []).filter((t) => now - t < 60_000);
    if (recent.length >= 10) {
      return NextResponse.json({
        suggestions: getStaticFallback(stopName),
        source: 'fallback_rate_limit',
      });
    }
    recent.push(now);
    RATE_LIMIT_MAP.set(ip, recent);

    const supabase = await createServerSupabase();

    // Check DB cache first
    const { data: cached } = await supabase
      .from('stop_suggestions_cache')
      .select('suggestions')
      .ilike('stop_name', stopName)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (cached?.suggestions && Array.isArray(cached.suggestions)) {
      return NextResponse.json({ suggestions: cached.suggestions, source: 'cache' });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      const fallback = getStaticFallback(stopName);
      return NextResponse.json({ suggestions: fallback, source: 'fallback' });
    }

    // Call Gemini with 8s timeout
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);

    try {
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
          apiKey
        )}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    text: `Give exactly 3 concise, practical travel tips (1 short sentence each) for a group trip stop in "${stopName}". Return ONLY a JSON array of 3 strings.`,
                  },
                ],
              },
            ],
          }),
        }
      );
      clearTimeout(timer);

      if (!resp.ok) {
        return NextResponse.json({ suggestions: getStaticFallback(stopName), source: 'fallback' });
      }

      const data = await resp.json();
      const text: string = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
      const match = text.match(/\[[\s\S]*\]/);
      if (match) {
        const parsed = JSON.parse(match[0]);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const clean = parsed.slice(0, 3).map((s) => String(s));
          await supabase.from('stop_suggestions_cache').insert({
            trip_id: tripId ?? null,
            stop_name: stopName,
            suggestions: clean,
          });
          return NextResponse.json({ suggestions: clean, source: 'gemini' });
        }
      }
    } catch {
      clearTimeout(timer);
    }

    return NextResponse.json({ suggestions: getStaticFallback(stopName), source: 'fallback' });
  } catch {
    return NextResponse.json({ error: 'Failed to generate suggestions' }, { status: 500 });
  }
}
