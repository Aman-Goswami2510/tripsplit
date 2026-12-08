'use client';

import * as React from 'react';
import { motion, useReducedMotion } from 'motion/react';

const COLORS = ['#0d9488', '#f97316', '#2563eb', '#8b5cf6', '#10b981', '#eab308'];

export function ConfettiBurst({ active }: { active: boolean }) {
  const prefersReduced = useReducedMotion();
  const particles = React.useMemo(
    () =>
      Array.from({ length: 28 }, (_, i) => {
        const angle = (i / 28) * Math.PI * 2;
        const dist = 70 + (i % 5) * 28;
        return {
          id: i,
          x: Math.cos(angle) * dist,
          y: Math.sin(angle) * dist - 40,
          rot: (i * 47) % 360,
          color: COLORS[i % COLORS.length],
        };
      }),
    []
  );

  if (!active || prefersReduced) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center overflow-hidden"
    >
      {particles.map((p) => (
        <motion.span
          key={p.id}
          initial={{ opacity: 1, x: 0, y: 0, scale: 1, rotate: 0 }}
          animate={{ opacity: 0, x: p.x, y: p.y + 120, scale: 0.4, rotate: p.rot }}
          transition={{ duration: 1.15, ease: 'easeOut' }}
          style={{ backgroundColor: p.color }}
          className="absolute h-2.5 w-2.5 rounded-sm"
        />
      ))}
    </div>
  );
}
