'use client';

import * as React from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { Train, Car, Bus, CheckCircle2, MessageSquare } from 'lucide-react';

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

const CHAT_LOOP = [
  { who: 'Riya', text: 'Dinner in Jaipur: ₹2,400' },
  { who: 'Karan', text: 'Scooters in Pushkar: ₹1,200' },
];

export function LiveTripCard() {
  const prefersReduced = useReducedMotion();
  const [showAjmer, setShowAjmer] = React.useState(true);
  const [chatIdx, setChatIdx] = React.useState(0);

  React.useEffect(() => {
    if (prefersReduced) return;
    const id = setInterval(() => {
      setShowAjmer((prev) => !prev);
      setChatIdx((prev) => (prev + 1) % CHAT_LOOP.length);
    }, 4200);
    return () => clearInterval(id);
  }, [prefersReduced]);

  const stops = React.useMemo(() => {
    if (!showAjmer) return BASE_STOPS;
    return [
      BASE_STOPS[0],
      BASE_STOPS[1],
      { id: 'ajmer', name: 'Ajmer', mode: 'Cab', tag: 'Added Day 3', isNew: true },
      BASE_STOPS[2],
      BASE_STOPS[3],
    ];
  }, [showAjmer]);

  const activeChat = CHAT_LOOP[chatIdx];

  return (
    <motion.div
      initial={{ opacity: prefersReduced ? 1 : 0, y: prefersReduced ? 0 : 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: 'easeOut', delay: 0.1 }}
      className="glass rounded-[28px] p-5 sm:p-6 space-y-4 relative overflow-hidden"
    >
      {/* Top header */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-block h-2 w-2 rounded-full bg-teal-600 dark:bg-teal-400" />
            <span className="text-[12px] font-semibold uppercase tracking-[0.06em] text-primary">
              Live Trip Preview
            </span>
          </div>
          <h2 className="text-base font-bold tracking-[-0.01em] mt-0.5">
            Rajasthan Trip · 6 Days
          </h2>
        </div>
        <span className="rounded-lg border border-orange-500/25 bg-orange-500/10 px-2.5 py-1 text-[11px] font-semibold text-orange-700 dark:text-orange-300">
          Neha joined Day 4
        </span>
      </div>

      {/* Mini Route Timeline */}
      <div className="rounded-[16px] border border-border/80 bg-card/85 p-3.5 space-y-1">
        <AnimatePresence initial={false}>
          {stops.map((s, idx) => (
            <motion.div
              key={s.id}
              layout
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.4, ease: 'easeOut' }}
              className="flex items-center justify-between text-xs py-1"
            >
              <div className="flex items-center gap-2.5">
                <span
                  className={`h-2 w-2 rounded-full ${
                    idx === 0
                      ? 'bg-primary'
                      : idx === stops.length - 1
                        ? 'bg-slate-900 dark:bg-slate-100'
                        : 'isNew' in s && s.isNew
                          ? 'bg-orange-500'
                          : 'bg-slate-400'
                  }`}
                />
                <span className="font-semibold">{s.name}</span>
                {s.mode && (
                  <span className="inline-flex items-center gap-1 rounded-lg bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                    {s.mode === 'Train' && <Train className="h-3 w-3 text-primary" strokeWidth={1.75} />}
                    {s.mode === 'Cab' && <Car className="h-3 w-3 text-primary" strokeWidth={1.75} />}
                    {s.mode === 'Bus' && <Bus className="h-3 w-3 text-primary" strokeWidth={1.75} />}
                    {s.mode}
                  </span>
                )}
              </div>
              <span className="text-[11px] text-muted-foreground">{s.tag}</span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* Live Balances */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-[12px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
          <span>Live Balances</span>
          <span className="normal-case tracking-normal text-[11px] flex items-center gap-1 text-muted-foreground">
            <MessageSquare className="h-3 w-3 text-primary" strokeWidth={1.75} />
            {activeChat.who}: {activeChat.text}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {BALANCES.map((b) => (
            <div
              key={b.name}
              className="flex items-center justify-between rounded-xl border border-border/80 bg-card/85 px-3 py-2 text-xs"
            >
              <span className="font-semibold">{b.name}</span>
              <span
                className={`money-tabular rounded-lg px-2 py-0.5 font-bold ${
                  b.positive ? 'money-pos' : 'money-neg'
                }`}
              >
                {b.positive ? '+' : '-'}₹{Math.abs(b.net).toLocaleString('en-IN')}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Settlement Footer */}
      <div className="flex items-center justify-between rounded-xl border border-primary/20 bg-primary/8 px-3.5 py-2.5 text-xs font-semibold text-primary">
        <span className="flex items-center gap-1.5">
          <CheckCircle2 className="h-4 w-4" strokeWidth={1.75} /> 3 payments settle everyone
        </span>
        <span className="money-tabular text-[11px] text-muted-foreground">Minimal transfers</span>
      </div>
    </motion.div>
  );
}
