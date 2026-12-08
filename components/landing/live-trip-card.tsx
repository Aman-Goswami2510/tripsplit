'use client';

import * as React from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { Train, Car, Bus, Sparkles, CheckCircle2 } from 'lucide-react';

const BASE_STOPS = [
  { id: 'delhi', name: 'Delhi', mode: null as string | null, tag: 'Day 1' },
  { id: 'jaipur', name: 'Jaipur', mode: 'Train', tag: 'Day 1–2' },
  { id: 'pushkar', name: 'Pushkar', mode: 'Cab', tag: 'Day 3–4' },
  { id: 'udaipur', name: 'Udaipur', mode: 'Bus', tag: 'Day 5–6' },
];

const BALANCES = [
  { name: 'Aman', net: 4900, positive: true },
  { name: 'Riya', net: -1700, positive: false },
  { name: 'Karan', net: -2900, positive: false },
  { name: 'Neha', net: -300, positive: false },
];

export function LiveTripCard() {
  const prefersReduced = useReducedMotion();
  const [showAjmer, setShowAjmer] = React.useState(true);
  const [step, setStep] = React.useState(0);

  React.useEffect(() => {
    if (prefersReduced) return;
    const id = setInterval(() => {
      setStep((s) => (s + 1) % 2);
      setShowAjmer((prev) => !prev);
    }, 3400);
    return () => clearInterval(id);
  }, [prefersReduced]);

  const stops = React.useMemo(() => {
    if (!showAjmer) return BASE_STOPS;
    return [
      BASE_STOPS[0],
      BASE_STOPS[1],
      { id: 'ajmer', name: 'Ajmer', mode: 'Cab', tag: 'Inserted Day 3', isNew: true },
      BASE_STOPS[2],
      BASE_STOPS[3],
    ];
  }, [showAjmer]);

  return (
    <motion.div
      initial={{ opacity: prefersReduced ? 1 : 0, y: prefersReduced ? 0 : 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.55, delay: 0.15 }}
      className="glass-card rounded-3xl p-5 sm:p-6 space-y-4 relative overflow-hidden"
    >
      {/* Top header */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-block h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-[11px] font-bold uppercase tracking-wider text-primary">
              Live Trip Preview
            </span>
          </div>
          <h2 className="text-base font-extrabold tracking-tight mt-0.5">
            Rajasthan Trip · 6 Days
          </h2>
        </div>
        <span className="rounded-full bg-accent/15 px-2.5 py-1 text-[11px] font-bold text-accent">
          4 Travelers
        </span>
      </div>

      {/* Mini Animated Route Timeline */}
      <div className="rounded-2xl border border-border/70 bg-background/60 p-3.5 space-y-1.5">
        <AnimatePresence initial={false}>
          {stops.map((s, idx) => (
            <motion.div
              key={s.id}
              layout
              initial={{ opacity: 0, height: 0, y: -6 }}
              animate={{ opacity: 1, height: 'auto', y: 0 }}
              exit={{ opacity: 0, height: 0, y: -6 }}
              transition={{ duration: 0.35 }}
              className="flex items-center justify-between text-xs py-1"
            >
              <div className="flex items-center gap-2.5">
                <span
                  className={`h-2.5 w-2.5 rounded-full ${
                    idx === 0
                      ? 'bg-primary'
                      : idx === stops.length - 1
                        ? 'bg-accent'
                        : 'isNew' in s && s.isNew
                          ? 'bg-amber-500 ring-4 ring-amber-500/20'
                          : 'bg-foreground/70'
                  }`}
                />
                <span className="font-bold">{s.name}</span>
                {s.mode && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">
                    {s.mode === 'Train' && <Train className="h-2.5 w-2.5 text-blue-600" />}
                    {s.mode === 'Cab' && <Car className="h-2.5 w-2.5 text-teal-600" />}
                    {s.mode === 'Bus' && <Bus className="h-2.5 w-2.5 text-amber-600" />}
                    {s.mode}
                  </span>
                )}
              </div>
              <span className="text-[11px] text-muted-foreground">{s.tag}</span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* Mini Live Balances */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
          <span>Live Balances</span>
          <span className="text-primary flex items-center gap-1">
            <Sparkles className="h-3 w-3" /> Neha joined Day 4
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {BALANCES.map((b) => (
            <div
              key={b.name}
              className="flex items-center justify-between rounded-xl border border-border/70 bg-background/60 px-3 py-2 text-xs"
            >
              <span className="font-semibold">{b.name}</span>
              <motion.span
                key={`${b.name}-${step}`}
                initial={{ opacity: 0.7, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className={`font-mono font-extrabold ${
                  b.positive ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
                }`}
              >
                {b.positive ? '+' : '-'}₹{Math.abs(b.net).toLocaleString('en-IN')}
              </motion.span>
            </div>
          ))}
        </div>
      </div>

      {/* Settlement Footer */}
      <div className="flex items-center justify-between rounded-xl bg-primary/10 px-3.5 py-2.5 text-xs font-bold text-primary">
        <span className="flex items-center gap-1.5">
          <CheckCircle2 className="h-4 w-4" /> 3 payments settle everyone
        </span>
        <span className="font-mono text-[11px]">Min-Transfer DP</span>
      </div>
    </motion.div>
  );
}
