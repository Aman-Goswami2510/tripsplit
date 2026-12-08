'use client';

import * as React from 'react';
import { motion, useInView, useReducedMotion } from 'motion/react';
import {
  Map,
  UserPlus,
  Receipt,
  Scale,
  Route,
  Clock,
  Wifi,
  Sparkles,
  MapPin,
} from 'lucide-react';

const STEPS = [
  {
    num: '01',
    title: 'Plan route',
    desc: 'Build a multi-stop timeline with car, train, bus, flight, bike, or walk legs.',
    icon: Map,
  },
  {
    num: '02',
    title: 'Invite friends',
    desc: 'Share a 6-character code or QR link. Join dates are recorded automatically.',
    icon: UserPlus,
  },
  {
    num: '03',
    title: 'Track expenses',
    desc: 'Log equal, exact, percent, or share splits. Late joiners are excluded automatically.',
    icon: Receipt,
  },
  {
    num: '04',
    title: 'Settle fairly',
    desc: 'Close the trip for spending charts and the minimum-transfer settlement plan.',
    icon: Scale,
  },
];

const FEATURES = [
  {
    title: 'Multi-stop routes & leg modes',
    desc: 'Insert stops mid-trip, drag to reorder, and switch travel modes per leg in real time.',
    icon: Route,
  },
  {
    title: 'Late-joiner & early-leaver splits',
    desc: 'Only members active at expense time are charged by default, with admin override.',
    icon: Clock,
  },
  {
    title: 'Live balances & audit trail',
    desc: 'See Paid, Consumed, Net, and "Why do I owe this?" per person at any moment.',
    icon: Scale,
  },
  {
    title: 'Minimum-transfer settlement',
    desc: 'Exact solver collapses circular debts into the fewest possible transfers.',
    icon: Sparkles,
  },
  {
    title: 'Realtime sync & offline cache',
    desc: 'Changes appear across tabs via Supabase Realtime with 10s polling fallback.',
    icon: Wifi,
  },
  {
    title: 'Interactive map & stop tips',
    desc: 'OpenStreetMap + Leaflet route visualization paired with cached stop suggestions.',
    icon: MapPin,
  },
];

function CountUpStat({ target, suffix = '', label }: { target: number; suffix?: string; label: string }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.1 });
  const prefersReduced = useReducedMotion();
  const [val, setVal] = React.useState(target);

  React.useEffect(() => {
    if (!inView || prefersReduced) return;
    const duration = 550;
    const t0 = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setVal(Math.round(target * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [inView, target, prefersReduced]);

  return (
    <div ref={ref} className="text-center">
      <div className="money-tabular text-2xl sm:text-3xl font-bold text-primary">
        {val}
        {suffix}
      </div>
      <div className="mt-1 text-xs font-medium text-muted-foreground">{label}</div>
    </div>
  );
}

export default function BelowFoldSections() {
  const prefersReduced = useReducedMotion();

  return (
    <div className="relative z-10 border-t border-border bg-background">
      {/* Stats Strip */}
      <section className="mx-auto max-w-5xl px-4 py-12">
        <div className="rounded-[20px] border border-border bg-card grid grid-cols-2 sm:grid-cols-4 gap-6 p-6">
          <CountUpStat target={100} suffix="%" label="Integer minor-unit math" />
          <CountUpStat target={4} suffix=" taps" label="Equal-split entry" />
          <CountUpStat target={0} label="Floating-point drift" />
          <CountUpStat target={5} suffix=" charts" label="Trip summary" />
        </div>
      </section>

      {/* How it works */}
      <section className="mx-auto max-w-5xl px-4 py-10 space-y-6">
        <motion.div
          initial={{ opacity: prefersReduced ? 1 : 0, y: prefersReduced ? 0 : 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.45, ease: 'easeOut' }}
          className="text-center space-y-1.5"
        >
          <span className="text-[12px] font-semibold uppercase tracking-[0.06em] text-primary">
            How it works
          </span>
          <h2 className="text-2xl sm:text-3xl font-bold tracking-[-0.02em]">
            From first pin to final settlement
          </h2>
        </motion.div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, idx) => {
            const Icon = s.icon;
            return (
              <motion.div
                key={s.num}
                initial={{ opacity: prefersReduced ? 1 : 0, y: prefersReduced ? 0 : 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{ duration: 0.4, delay: idx * 0.06, ease: 'easeOut' }}
                className="rounded-[20px] border border-border bg-card p-5 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Icon className="h-5 w-5" strokeWidth={1.75} />
                  </div>
                  <span className="money-tabular text-xs font-bold text-muted-foreground">
                    {s.num}
                  </span>
                </div>
                <h3 className="font-bold text-base">{s.title}</h3>
                <p className="text-xs text-muted-foreground leading-relaxed">{s.desc}</p>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* Feature Cards */}
      <section className="mx-auto max-w-5xl px-4 py-10 space-y-6">
        <motion.div
          initial={{ opacity: prefersReduced ? 1 : 0, y: prefersReduced ? 0 : 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.45, ease: 'easeOut' }}
          className="text-center space-y-1.5"
        >
          <span className="text-[12px] font-semibold uppercase tracking-[0.06em] text-primary">
            Capabilities
          </span>
          <h2 className="text-2xl sm:text-3xl font-bold tracking-[-0.02em]">
            Built for real-world group trips
          </h2>
        </motion.div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f, idx) => {
            const Icon = f.icon;
            return (
              <motion.div
                key={f.title}
                initial={{ opacity: prefersReduced ? 1 : 0, y: prefersReduced ? 0 : 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.4, delay: idx * 0.05, ease: 'easeOut' }}
                className="rounded-[20px] border border-border bg-card p-5 space-y-2.5 transition-colors hover:border-primary/40"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Icon className="h-5 w-5" strokeWidth={1.75} />
                </div>
                <h3 className="font-bold text-sm">{f.title}</h3>
                <p className="text-xs text-muted-foreground leading-relaxed">{f.desc}</p>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border py-8 px-4">
        <div className="mx-auto max-w-5xl flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-muted-foreground">
          <span>Built for GDG IIT Patna x Hack2Skill</span>
          <a
            href="https://github.com/Aman-Goswami2510/tripsplit"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 font-semibold text-foreground hover:text-primary transition-colors"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
              <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z" />
            </svg>
            Aman-Goswami2510/tripsplit
          </a>
        </div>
      </footer>
    </div>
  );
}
