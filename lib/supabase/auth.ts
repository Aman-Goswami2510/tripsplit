import { createClient } from './client';

const DISPLAY_NAME_KEY = 'tripsplit_display_name';

export function getStoredDisplayName(): string {
  if (typeof window === 'undefined') return '';
  return localStorage.getItem(DISPLAY_NAME_KEY) ?? '';
}

export function setStoredDisplayName(name: string) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(DISPLAY_NAME_KEY, name.trim());
}

/**
 * Ensures the user has a valid Supabase session (Anonymous Auth on first visit).
 * Returns the authenticated user ID.
 */
export async function ensureAnonymousSession(displayName?: string): Promise<string> {
  const supabase = createClient();
  const { data: sessionData } = await supabase.auth.getSession();

  let userId = sessionData.session?.user?.id;

  if (!userId) {
    const { data, error } = await supabase.auth.signInAnonymously();
    if (error || !data.user) {
      throw new Error(error?.message ?? 'Failed to sign in anonymously');
    }
    userId = data.user.id;
  }

  const finalName = displayName?.trim() || getStoredDisplayName();
  if (finalName) {
    setStoredDisplayName(finalName);
    await supabase.from('profiles').upsert({
      id: userId,
      display_name: finalName,
      updated_at: new Date().toISOString(),
    });
  }

  return userId;
}
