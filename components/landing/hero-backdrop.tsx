'use client';

import * as React from 'react';
import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react';

const PINS = [
  { name: 'Delhi', x: 80, y: 95, delay: 0.25 },
  { name: 'Jaipur', x: 230, y: 190, delay: 0.55 },
  { name: 'Pushkar', x: 370, y: 150, delay: 0.85 },
  { name: 'Udaipur', x: 485, y: 285, delay: 1.15 },
];

export function HeroBackdrop() {
  const prefersReduced = useReducedMotion();
  const [mouse, setMouse] = React.useState({ x: 0, y: 0 });
  const { scrollY } = useScroll();
  const scrollParallaxY = useTransform(scrollY, [0, 500], [0, -20]);

  React.useEffect(() => {
    if (prefersReduced) return;
    if (window.matchMedia('(pointer: coarse)').matches) return;
    const onMove = (e: MouseEvent) => {
      const nx = (e.clientX / window.innerWidth - 0.5) * 10;
      const ny = (e.clientY / window.innerHeight - 0.5) * 8;
      setMouse({ x: nx, y: ny });
    };
    window.addEventListener('mousemove', onMove, { passive: true });
    return () => window.removeEventListener('mousemove', onMove);
  }, [prefersReduced]);

  return (
    <motion.div
      aria-hidden="true"
      style={{
        y: prefersReduced ? 0 : scrollParallaxY,
        transform: prefersReduced
          ? undefined
          : `translate3d(${mouse.x * 0.35}px, ${mouse.y * 0.35}px, 0)`,
      }}
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
    >
      {/* 3 soft blurred colour blobs behind header and right hero card */}
      <div
        className="absolute -top-24 right-[8%] h-[420px] w-[420px] rounded-full opacity-25 dark:opacity-20 blur-[90px]"
        style={{ background: 'radial-gradient(circle, rgba(13,148,136,0.65), transparent 70%)' }}
      />
      <div
        className="absolute top-36 right-[24%] h-[340px] w-[340px] rounded-full opacity-20 dark:opacity-15 blur-[90px]"
        style={{ background: 'radial-gradient(circle, rgba(217,119,6,0.45), transparent 70%)' }}
      />
      <div
        className="absolute top-12 left-[18%] h-[300px] w-[300px] rounded-full opacity-18 dark:opacity-12 blur-[90px]"
        style={{ background: 'radial-gradient(circle, rgba(56,189,248,0.45), transparent 70%)' }}
      />

      {/* Subtle 3.5% grain/noise overlay */}
      <svg className="absolute inset-0 h-full w-full opacity-[0.035]" xmlns="http://www.w3.org/2000/svg">
        <filter id="tripsplit-noise">
          <feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="3" stitchTiles="stitch" />
        </filter>
        <rect width="100%" height="100%" filter="url(#tripsplit-noise)" />
      </svg>

      {/* Route SVG strictly confined to the right half behind the hero card (never crosses left text) */}
      <div className="hidden lg:block absolute top-14 right-0 w-[52%] h-[420px] opacity-[0.16] dark:opacity-[0.14]">
        <svg viewBox="0 0 560 360" fill="none" className="w-full h-full">
          <path
            id="plane-path-right"
            d="M 20 42 Q 260 8 540 58"
            stroke="#0d9488"
            strokeWidth="1.25"
            strokeDasharray="5 7"
            strokeOpacity="0.45"
          />
          {!prefersReduced && (
            <g>
              <animateMotion dur="16s" repeatCount="indefinite" rotate="auto">
                <mpath href="#plane-path-right" />
              </animateMotion>
              <path d="M-7 -3.5 L7 0 L-7 3.5 L-4.5 0 Z" fill="#0d9488" opacity="0.85" />
            </g>
          )}

          <motion.path
            id="hero-route-right"
            d="M 80 95 C 145 110, 175 195, 230 190 C 295 185, 315 135, 370 150 C 430 168, 445 265, 485 285"
            stroke="#0d9488"
            strokeWidth="2"
            strokeDasharray="6 6"
            strokeLinecap="round"
            initial={{ pathLength: prefersReduced ? 1 : 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 1.8, ease: 'easeOut' }}
          />

          {!prefersReduced && (
            <g>
              <animateMotion dur="14s" repeatCount="indefinite" rotate="auto">
                <mpath href="#hero-route-right" />
              </animateMotion>
              <rect x="-7" y="-4" width="14" height="8" rx="2.5" fill="#0d9488" />
            </g>
          )}

          {PINS.map((pin) => (
            <g key={pin.name}>
              <motion.circle
                cx={pin.x}
                cy={pin.y}
                r="4.5"
                fill="#0d9488"
                stroke="#ffffff"
                strokeWidth="1.5"
                initial={{ scale: prefersReduced ? 1 : 0 }}
                animate={{ scale: 1 }}
                transition={{ duration: 0.45, delay: pin.delay, ease: 'easeOut' }}
              />
            </g>
          ))}
        </svg>
      </div>
    </motion.div>
  );
}
