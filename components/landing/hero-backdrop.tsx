'use client';

import * as React from 'react';
import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react';

const CHAT_MESSAGES = [
  { who: 'Aman', color: '#0d9488', text: 'Who paid for dinner? 🍽️' },
  { who: 'Riya', color: '#f97316', text: 'Riya! ₹2,400' },
  { who: 'Neha', color: '#8b5cf6', text: 'Neha just joined 🎉' },
  { who: 'Karan', color: '#2563eb', text: 'Split 4 ways ✅' },
  { who: 'Aman', color: '#0d9488', text: 'Settle up in 3 taps 💸' },
];

const PINS = [
  { name: 'Delhi', x: 140, y: 120, delay: 0.2 },
  { name: 'Jaipur', x: 350, y: 245, delay: 0.55 },
  { name: 'Pushkar', x: 630, y: 205, delay: 0.9 },
  { name: 'Udaipur', x: 890, y: 360, delay: 1.25 },
];

export function HeroBackdrop() {
  const prefersReduced = useReducedMotion();
  const [paused, setPaused] = React.useState(false);
  const [mouse, setMouse] = React.useState({ x: 0, y: 0 });
  const [chatIdx, setChatIdx] = React.useState(0);

  const { scrollY } = useScroll();
  const scrollParallaxY = useTransform(scrollY, [0, 500], [0, -28]);

  React.useEffect(() => {
    const onVis = () => setPaused(document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  React.useEffect(() => {
    if (prefersReduced || paused) return;
    const id = setInterval(() => {
      setChatIdx((prev) => (prev + 1) % CHAT_MESSAGES.length);
    }, 2600);
    return () => clearInterval(id);
  }, [prefersReduced, paused]);

  React.useEffect(() => {
    if (prefersReduced) return;
    const isCoarse = window.matchMedia('(pointer: coarse)').matches;
    if (isCoarse) return;
    const onMove = (e: MouseEvent) => {
      const nx = (e.clientX / window.innerWidth - 0.5) * 16;
      const ny = (e.clientY / window.innerHeight - 0.5) * 12;
      setMouse({ x: nx, y: ny });
    };
    window.addEventListener('mousemove', onMove, { passive: true });
    return () => window.removeEventListener('mousemove', onMove);
  }, [prefersReduced]);

  const activeChat = CHAT_MESSAGES[chatIdx];

  return (
    <motion.div
      aria-hidden="true"
      style={{
        y: prefersReduced ? 0 : scrollParallaxY,
        transform: prefersReduced ? undefined : `translate3d(${mouse.x * 0.45}px, ${mouse.y * 0.45}px, 0)`,
      }}
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
    >
      {/* 1. Faint topographic / map grid drifting slowly */}
      <svg
        className="absolute -inset-6 h-[110%] w-[110%] opacity-[0.06] dark:opacity-[0.08] animate-map-drift"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <pattern id="trip-grid" width="48" height="48" patternUnits="userSpaceOnUse">
            <path d="M 48 0 L 0 0 0 48" fill="none" stroke="currentColor" strokeWidth="0.7" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#trip-grid)" className="text-teal-700 dark:text-teal-300" />
      </svg>

      {/* 2. Winding route SVG + Pins + Moving Vehicles */}
      <svg
        viewBox="0 0 1050 500"
        fill="none"
        className="absolute inset-x-0 top-12 mx-auto w-full max-w-6xl opacity-[0.26] dark:opacity-[0.22]"
        preserveAspectRatio="xMidYMid slice"
      >
        {/* Top plane flight path */}
        <path
          id="plane-path"
          d="M -40 78 Q 380 18 1090 95"
          stroke="#f97316"
          strokeWidth="1.75"
          strokeDasharray="6 8"
          strokeOpacity="0.45"
        />

        {/* Plane flying across top */}
        {!prefersReduced && (
          <g>
            <animateMotion dur="14s" repeatCount="indefinite" rotate="auto">
              <mpath href="#plane-path" />
            </animateMotion>
            <path
              d="M-8 -4 L8 0 L-8 4 L-5 0 Z"
              fill="#f97316"
              opacity="0.85"
            />
          </g>
        )}

        {/* Main Rajasthan route path */}
        <motion.path
          id="hero-route-path"
          d="M 140 120 C 230 140, 270 255, 350 245 C 460 230, 530 175, 630 205 C 745 240, 790 345, 890 360"
          stroke="#0d9488"
          strokeWidth="2.5"
          strokeDasharray="8 7"
          strokeLinecap="round"
          initial={{ pathLength: prefersReduced ? 1 : 0, opacity: 0.7 }}
          animate={{ pathLength: 1, opacity: 0.75 }}
          transition={{ duration: 2.2, ease: 'easeOut' }}
        />

        {/* Car / Cab moving along route */}
        {!prefersReduced && (
          <g>
            <animateMotion dur="12s" repeatCount="indefinite" rotate="auto">
              <mpath href="#hero-route-path" />
            </animateMotion>
            <rect x="-8" y="-5" width="16" height="10" rx="3" fill="#0d9488" />
            <circle cx="-4" cy="5" r="2" fill="#0f172a" />
            <circle cx="4" cy="5" r="2" fill="#0f172a" />
          </g>
        )}

        {/* Train moving along route (offset phase) */}
        {!prefersReduced && (
          <g>
            <animateMotion dur="15s" begin="4s" repeatCount="indefinite" rotate="auto">
              <mpath href="#hero-route-path" />
            </animateMotion>
            <rect x="-10" y="-4" width="20" height="8" rx="2.5" fill="#2563eb" />
          </g>
        )}

        {/* Small bike moving along route */}
        {!prefersReduced && (
          <g>
            <animateMotion dur="17s" begin="8s" repeatCount="indefinite" rotate="auto">
              <mpath href="#hero-route-path" />
            </animateMotion>
            <circle cx="-4" cy="3" r="2.5" stroke="#f97316" strokeWidth="1.5" />
            <circle cx="4" cy="3" r="2.5" stroke="#f97316" strokeWidth="1.5" />
            <path d="M-4 3 L0 -2 L4 3" stroke="#f97316" strokeWidth="1.5" />
          </g>
        )}

        {/* Route Pins with ripple pulse */}
        {PINS.map((pin) => (
          <g key={pin.name}>
            {!prefersReduced && (
              <motion.circle
                cx={pin.x}
                cy={pin.y}
                r="14"
                stroke="#0d9488"
                strokeWidth="1.5"
                initial={{ scale: 0.6, opacity: 0 }}
                animate={{ scale: [0.8, 1.5, 0.8], opacity: [0.45, 0, 0.45] }}
                transition={{ duration: 3, delay: pin.delay, repeat: Infinity }}
              />
            )}
            <motion.circle
              cx={pin.x}
              cy={pin.y}
              r="5.5"
              fill="#0d9488"
              stroke="#ffffff"
              strokeWidth="2"
              initial={{ scale: prefersReduced ? 1 : 0 }}
              animate={{ scale: 1 }}
              transition={{ duration: 0.4, delay: pin.delay }}
            />
            <text
              x={pin.x + 10}
              y={pin.y + 4}
              fontSize="12"
              fontWeight="700"
              fill="currentColor"
              className="text-slate-600 dark:text-slate-300"
            >
              {pin.name}
            </text>
          </g>
        ))}
      </svg>

      {/* 3. Friends chatting + floating avatars (desktop outer margins so zero overlap) */}
      <div className="hidden lg:block">
        <motion.div
          animate={prefersReduced || paused ? undefined : { y: [0, -8, 0] }}
          transition={{ duration: 4.2, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute left-6 bottom-12 flex items-center gap-2.5 opacity-65"
        >
          <div className="flex -space-x-2">
            {[
              { name: 'A', bg: 'bg-teal-600' },
              { name: 'R', bg: 'bg-orange-500' },
              { name: 'K', bg: 'bg-blue-600' },
              { name: 'N', bg: 'bg-violet-600' },
            ].map((a) => (
              <div
                key={a.name}
                className={`flex h-7 w-7 items-center justify-center rounded-full ${a.bg} text-[11px] font-bold text-white ring-2 ring-background`}
              >
                {a.name}
              </div>
            ))}
          </div>
          <motion.div
            key={chatIdx}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="rounded-2xl rounded-bl-sm border border-border/70 bg-card/80 px-3 py-1.5 text-xs font-medium text-muted-foreground shadow-xs backdrop-blur-sm"
          >
            <span className="font-bold text-foreground">{activeChat.who}:</span> {activeChat.text}
          </motion.div>
        </motion.div>

        {/* 4. Soft floating ₹ money motion + mini split */}
        <motion.div
          animate={prefersReduced || paused ? undefined : { y: [0, -16, 0], opacity: [0.35, 0.55, 0.35] }}
          transition={{ duration: 5.5, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute right-8 top-24 flex items-center gap-1.5 rounded-full border border-teal-500/20 bg-teal-500/10 px-3 py-1 text-xs font-bold text-teal-700 dark:text-teal-300"
        >
          <span>₹2,400</span>
          <span className="opacity-60">→</span>
          <span>₹800 × 3</span>
        </motion.div>
      </div>
    </motion.div>
  );
}
