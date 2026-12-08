'use client';

import * as React from 'react';
import { m } from 'motion/react';
import { useStoryClock } from './story-clock';

const ROUTE_PATH_BEFORE =
  'M 70 95 C 135 110, 165 190, 225 185 C 290 180, 325 140, 385 155 C 445 172, 460 265, 500 285';
const ROUTE_PATH_WITH_AJMER =
  'M 70 95 C 135 110, 165 190, 225 185 C 268 182, 285 212, 312 208 C 345 204, 358 148, 385 155 C 445 172, 460 265, 500 285';
const PLANE_PATH = 'M 20 42 Q 260 8 540 58';

const PINS = [
  { name: 'Delhi', x: 70, y: 95, at: 0.2 },
  { name: 'Jaipur', x: 225, y: 185, at: 0.9 },
  { name: 'Pushkar', x: 385, y: 155, at: 1.6 },
  { name: 'Udaipur', x: 500, y: 285, at: 2.2 },
];

export function HeroBackdrop() {
  const { beatTime, prefersReduced, subscribe } = useStoryClock();
  const routeRef = React.useRef<SVGPathElement>(null);
  const planeRef = React.useRef<SVGPathElement>(null);
  const vehicleGroupRef = React.useRef<SVGGElement>(null);
  const planeGroupRef = React.useRef<SVGGElement>(null);

  // Imperative rAF DOM updates for vehicle & plane tangents (0 React re-renders)
  React.useEffect(() => {
    if (prefersReduced) return;
    return subscribe((t) => {
      const pathEl = routeRef.current;
      const vGroup = vehicleGroupRef.current;
      if (pathEl && vGroup) {
        if (t < 2.5) {
          vGroup.setAttribute('opacity', '0');
        } else {
          const len = pathEl.getTotalLength();
          const frac = Math.min(1, Math.max(0, (t - 2.5) / 9.5));
          const dist = frac * len;
          const p1 = pathEl.getPointAtLength(dist);
          const p2 = pathEl.getPointAtLength(Math.min(len, dist + 4));
          const angle = (Math.atan2(p2.y - p1.y, p2.x - p1.x) * 180) / Math.PI;
          vGroup.setAttribute('opacity', '1');
          vGroup.setAttribute('transform', `translate(${p1.x}, ${p1.y}) rotate(${angle})`);
        }
      }

      const pEl = planeRef.current;
      const pGroup = planeGroupRef.current;
      if (pEl && pGroup) {
        const pLen = pEl.getTotalLength();
        const pFrac = (t / 14) % 1;
        const pDist = pFrac * pLen;
        const pp1 = pEl.getPointAtLength(pDist);
        const pp2 = pEl.getPointAtLength(Math.min(pLen, pDist + 4));
        const pAngle = (Math.atan2(pp2.y - pp1.y, pp2.x - pp1.x) * 180) / Math.PI;
        pGroup.setAttribute('transform', `translate(${pp1.x}, ${pp1.y}) rotate(${pAngle})`);
      }
    });
  }, [prefersReduced, subscribe]);

  const ajmerVisible = beatTime >= 6.0 || prefersReduced;
  const nehaVisible = beatTime >= 8.0 || prefersReduced;
  const arrowsVisible = beatTime >= 12.5 || prefersReduced;
  const activeLeg = beatTime < 5.5 ? 'train' : beatTime < 9.5 ? 'car' : 'bus';

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
    >
      {/* Low-saturation colour washes (teal, sand, sky) so glass blur is visible */}
      <div className="absolute inset-0">
        <div
          className="absolute -top-24 right-[4%] h-[480px] w-[480px] rounded-full opacity-25 dark:opacity-20"
          style={{
            background: 'radial-gradient(circle, rgba(13,148,136,0.45) 0%, transparent 70%)',
          }}
        />
        <div
          className="absolute top-36 right-[22%] h-[400px] w-[400px] rounded-full opacity-22 dark:opacity-15"
          style={{
            background: 'radial-gradient(circle, rgba(194,94,26,0.32) 0%, transparent 70%)',
          }}
        />
        <div
          className="absolute top-8 left-[12%] h-[360px] w-[360px] rounded-full opacity-18 dark:opacity-12"
          style={{
            background: 'radial-gradient(circle, rgba(56,189,248,0.32) 0%, transparent 70%)',
          }}
        />
      </div>

      {/* Right-half choreographed 14s Story Scene SVG (never crosses left column) */}
      <div className="hidden lg:block absolute top-14 right-0 w-[52%] h-[440px] opacity-[0.22] dark:opacity-[0.18]">
        <svg viewBox="0 0 560 360" fill="none" className="w-full h-full">
          <path
            ref={planeRef}
            d={PLANE_PATH}
            stroke="#0d9488"
            strokeWidth="1.2"
            strokeDasharray="5 7"
            strokeOpacity="0.4"
          />
          <g ref={planeGroupRef} transform="translate(20, 42)">
            <path d="M-7 -3.5 L7 0 L-7 3.5 L-4.5 0 Z" fill="#0d9488" />
          </g>

          <m.path
            ref={routeRef}
            d={ajmerVisible ? ROUTE_PATH_WITH_AJMER : ROUTE_PATH_BEFORE}
            stroke="#0d9488"
            strokeWidth="2"
            strokeDasharray="6 6"
            strokeLinecap="round"
            initial={{ pathLength: prefersReduced ? 1 : 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 1.8, ease: 'easeOut' }}
          />

          <g ref={vehicleGroupRef} opacity={prefersReduced ? 1 : 0} transform="translate(225, 185)">
            <rect
              x="-8"
              y="-5"
              width="16"
              height="10"
              rx="3"
              fill={activeLeg === 'car' ? '#c25e1a' : '#0d9488'}
            />
          </g>

          {arrowsVisible && (
            <g stroke="#0d9488" strokeWidth="1.5" strokeOpacity="0.65">
              <line x1="225" y1="185" x2="70" y2="95" strokeDasharray="3 3" />
              <line x1="385" y1="155" x2="70" y2="95" strokeDasharray="3 3" />
              <line x1="500" y1="285" x2="70" y2="95" strokeDasharray="3 3" />
            </g>
          )}

          {PINS.map((pin) => (
            <circle
              key={pin.name}
              cx={pin.x}
              cy={pin.y}
              r="4.5"
              fill="#0d9488"
              stroke="#ffffff"
              strokeWidth="1.5"
              opacity={beatTime >= pin.at || prefersReduced ? 1 : 0.3}
            />
          ))}

          {ajmerVisible && (
            <circle cx="312" cy="208" r="5" fill="#c25e1a" stroke="#ffffff" strokeWidth="1.5" />
          )}

          {nehaVisible && (
            <circle
              cx="385"
              cy="155"
              r="11"
              stroke="#c25e1a"
              strokeWidth="1.5"
              strokeOpacity="0.6"
            />
          )}
        </svg>
      </div>
    </div>
  );
}
