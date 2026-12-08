'use client';

import * as React from 'react';
import { m } from 'motion/react';
import { Train, Car, Bus, CheckCircle2, ArrowRight, Clock } from 'lucide-react';
import { SCROLL_REVEAL } from '@/lib/motion';

const EDITORIAL_ROWS = [
  {
    eyebrow: 'Route',
    title: 'Insert stops mid-trip without breaking travel modes',
    body: 'Add Ajmer between Jaipur and Pushkar on Day 3. The new stop inherits the leg it split while Pushkar keeps its own mode.',
    preview: (
      <div className="rounded-2xl border border-border bg-card p-4 space-y-2 elev-raised text-xs">
        <div className="flex items-center justify-between">
          <span className="font-semibold flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-primary" /> Jaipur
          </span>
          <span className="inline-flex items-center gap-1 rounded-lg bg-muted px-2 py-0.5 text-muted-foreground">
            <Train className="h-3 w-3 text-primary" strokeWidth={1.75} /> Train
          </span>
        </div>
        <div className="flex items-center justify-between rounded-xl border border-accent/25 bg-accent/8 px-2.5 py-1.5">
          <span className="font-semibold flex items-center gap-2 text-accent">
            <span className="h-2 w-2 rounded-full bg-accent" /> Ajmer (inserted Day 3)
          </span>
          <span className="inline-flex items-center gap-1 rounded-lg bg-card px-2 py-0.5 text-muted-foreground">
            <Car className="h-3 w-3 text-primary" strokeWidth={1.75} /> Cab
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="font-semibold flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-slate-400" /> Pushkar → Udaipur
          </span>
          <span className="inline-flex items-center gap-1 rounded-lg bg-muted px-2 py-0.5 text-muted-foreground">
            <Bus className="h-3 w-3 text-primary" strokeWidth={1.75} /> Bus
          </span>
        </div>
      </div>
    ),
  },
  {
    eyebrow: 'Late joiners',
    title: 'Join on Day 4, pay only from Day 4 onward',
    body: 'Every member carries a server-stamped joined_at and optional left_at. Earlier hotel and dinner bills automatically exclude newcomers.',
    preview: (
      <div className="rounded-2xl border border-border bg-card p-4 space-y-2 elev-raised text-xs">
        <div className="flex items-center justify-between text-muted-foreground">
          <span>Jaipur Dinner · Day 2</span>
          <span className="money-tabular font-semibold text-foreground">₹ 2,400</span>
        </div>
        <div className="flex items-center justify-between rounded-lg bg-muted/60 px-2.5 py-1.5">
          <span className="font-medium">Aman, Riya, Karan</span>
          <span className="money-tabular font-bold text-foreground">₹ 800 each</span>
        </div>
        <div className="flex items-center justify-between rounded-lg border border-border px-2.5 py-1.5 opacity-60">
          <span className="flex items-center gap-1.5">
            <Clock className="h-3 w-3" strokeWidth={1.75} /> Neha
          </span>
          <span className="rounded-lg bg-muted px-2 py-0.5 text-[11px] font-medium">
            Joined Day 4
          </span>
        </div>
      </div>
    ),
  },
  {
    eyebrow: 'Fair splits',
    title: 'Equal, exact, percent, or shares — exact to the paisa',
    body: 'All amounts live as integer minor units. Largest-remainder rounding distributes odd paise deterministically so shares always sum to 100%.',
    preview: (
      <div className="rounded-2xl border border-border bg-card p-4 space-y-2 elev-raised text-xs">
        <div className="flex items-center justify-between">
          <span className="font-semibold">₹ 100.00 ÷ 3</span>
          <span className="rounded-lg bg-primary/10 px-2 py-0.5 text-primary font-semibold">
            0.00 drift
          </span>
        </div>
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-lg bg-muted px-2 py-1.5 money-tabular font-semibold">₹ 33.34</div>
          <div className="rounded-lg bg-muted px-2 py-1.5 money-tabular font-semibold">₹ 33.33</div>
          <div className="rounded-lg bg-muted px-2 py-1.5 money-tabular font-semibold">₹ 33.33</div>
        </div>
      </div>
    ),
  },
  {
    eyebrow: 'Settle up',
    title: 'Collapse circular debts into the fewest UPI transfers',
    body: 'An exact bitmask DP solver finds zero-sum subgroups and outputs the minimum payments needed to zero every balance.',
    preview: (
      <div className="rounded-2xl border border-border bg-card p-4 space-y-2 elev-raised text-xs">
        {[
          { from: 'Riya', to: 'Aman', amt: '₹ 1,700' },
          { from: 'Karan', to: 'Aman', amt: '₹ 2,900' },
          { from: 'Neha', to: 'Aman', amt: '₹ 300' },
        ].map((row) => (
          <div key={row.from} className="flex items-center justify-between rounded-lg bg-muted/50 px-2.5 py-1.5">
            <span className="flex items-center gap-1.5 font-semibold">
              {row.from} <ArrowRight className="h-3 w-3 text-primary" strokeWidth={1.75} /> {row.to}
            </span>
            <span className="money-tabular font-bold text-primary">{row.amt}</span>
          </div>
        ))}
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-primary pt-0.5">
          <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} /> 3 transfers settle all 4 balances
        </div>
      </div>
    ),
  },
];

export default function BelowFoldSections() {
  return (
    <div className="relative z-10 border-t border-border bg-background">
      {/* Verifiable Facts Strip */}
      <section className="mx-auto max-w-6xl px-4 py-10">
        <div className="rounded-2xl border border-border bg-card grid grid-cols-2 sm:grid-cols-4 gap-4 p-5 elev-flat">
          {[
            { value: '4 split types', sub: 'Equal, exact, percent, shares' },
            { value: 'Exact to the paisa', sub: 'Integer minor-unit math' },
            { value: 'Realtime + offline', sub: 'Live sync with local cache' },
            { value: 'Min-transfer DP', sub: 'Provably minimal settlements' },
          ].map((fact) => (
            <div key={fact.value} className="space-y-0.5">
              <div className="text-sm font-bold text-foreground">{fact.value}</div>
              <div className="text-xs text-muted-foreground">{fact.sub}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Editorial 4-section alternating sequence */}
      <section className="mx-auto max-w-6xl px-4 py-8 space-y-12">
        {EDITORIAL_ROWS.map((row, idx) => (
          <m.div
            key={row.eyebrow}
            {...SCROLL_REVEAL}
            className="grid gap-6 md:grid-cols-12 md:items-center"
          >
            <div
              className={`md:col-span-6 space-y-2 ${
                idx % 2 === 1 ? 'md:order-2' : ''
              }`}
            >
              <span className="text-[12px] font-semibold uppercase tracking-[0.06em] text-primary">
                {row.eyebrow}
              </span>
              <h2 className="text-xl sm:text-2xl font-bold tracking-[-0.02em]">
                {row.title}
              </h2>
              <p className="text-sm sm:text-base text-muted-foreground leading-[1.6]">
                {row.body}
              </p>
            </div>
            <div className={`md:col-span-6 ${idx % 2 === 1 ? 'md:order-1' : ''}`}>
              {row.preview}
            </div>
          </m.div>
        ))}
      </section>

      {/* Clean Footer */}
      <footer className="border-t border-border py-8 px-4 mt-8">
        <div className="mx-auto max-w-6xl flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-muted-foreground">
          <span>Built for GDG IIT Patna × Hack2Skill</span>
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
