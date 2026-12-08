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
  const { t, prefersReduced } = useStoryClock();
  const [mouse, setMouse] = React.useState({ x: 0, y: 0 });
  const routeRef = React.useRef<SVGPathElement>(null);
  const planeRef = React.useRef<SVGPathElement>(null);

  const [vehiclePose, setVehiclePose] = React.useState({ x: 70, y: 95, angle: 0 });
  const [planePose, setPlanePose] = React.useState({ x: 20, y: 42, angle: 0 });

  React.useEffect(() => {
    if (prefersReduced) return;
    if (window.matchMedia('(pointer: coarse)').matches) return;
    const onMove = (e: MouseEvent) => {
      setMouse({
        x: e.clientX / window.innerWidth - 0.5,
        y: e.clientY / window.innerHeight - 0.5,
      });
    };
    window.addEventListener('mousemove', onMove, { passive: true });
    return () => window.removeEventListener('mousemove', onMove);
  }, [prefersReduced]);

  // Compute vehicle & plane tangents from shared clock t
  React.useEffect(() => {
    const pathEl = routeRef.current;
    if (pathEl) {
      const len = pathEl.getTotalLength();
      const frac = Math.min(1, Math.max(0, (t - 2.5) / 9.5));
      const dist = frac * len;
      const p1 = pathEl.getPointAtLength(dist);
      const p2 = pathEl.getPointAtLength(Math.min(len, dist + 4));
      const angle = (Math.atan2(p2.y - p1.y, p2.x - p1.x) * 180) / Math.PI;
      setVehiclePose({ x: p1.x, y: p1.y, angle });
    }
    const pEl = planeRef.current;
    if (pEl) {
      const pLen = pEl.getTotalLength();
      const pFrac = (t / 14) % 1;
      const pDist = pFrac * pLen;
      const pp1 = pEl.getPointAtLength(pDist);
      const pp2 = pEl.getPointAtLength(Math.min(pLen, pDist + 4));
      const pAngle = (Math.atan2(pp2.y - pp1.y, pp2.x - pp1.x) * 180) / Math.PI;
      setPlanePose({ x: pp1.x, y: pp1.y, angle: pAngle });
    }
  }, [t]);

  const drawProgress = prefersReduced ? 1 : Math.min(1, t / 2.5);
  const ajmerVisible = t >= 6.0;
  const nehaVisible = t >= 8.0;
  const arrowsProgress = prefersReduced ? 1 : Math.min(1, Math.max(0, (t - 12.5) / 1.2));

  // Active vehicle mode by time segment
  const activeLeg = t < 5.5 ? 'train' : t < 9.5 ? 'car' : 'bus';

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
    >
      {/* Low-saturation colour washes (teal, sand, sky) so glass blur is visible */}
      <div
        style={{
          transform: prefersReduced ? undefined : `translate3d(${mouse.x * 4}px, ${mouse.y * 4}px, 0)`,
        }}
        className="absolute inset-0"
      >
        <div
          className="absolute -top-24 right-[6%] h-[440px] w-[440px] rounded-full opacity-25 dark:opacity-20 blur-[90px]"
          style={{ background: 'radial-gradient(circle, rgba(13,148,136,0.55), transparent 70%)' }}
        />
        <div
          className="absolute top-40 right-[24%] h-[360px] w-[360px] rounded-full opacity-22 dark:opacity-15 blur-[90px]"
          style={{ background: 'radial-gradient(circle, rgba(194,94,26,0.38), transparent 70%)' }}
        />
        <div
          className="absolute top-10 left-[14%] h-[320px] w-[320px] rounded-full opacity-18 dark:opacity-12 blur-[90px]"
          style={{ background: 'radial-gradient(circle, rgba(56,189,248,0.38), transparent 70%)' }}
        />
      </div>

      {/* Subtle 3% grain overlay */}
      <svg className="absolute inset-0 h-full w-full opacity-[0.03]" xmlns="http://www.w3.org/2000/svg">
        <filter id="tripsplit-grain">
          <feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="3" stitchTiles="stitch" />
        </filter>
        <rect width="100%" height="100%" filter="url(#tripsplit-grain)" />
      </svg>

      {/* Right-half choreographed 14s Story Scene SVG (never crosses left column) */}
      <div
        className="hidden lg:block absolute top-14 right-0 w-[52%] h-[440px] opacity-[0.22] dark:opacity-[0.18]"
        style={{
          transform: prefersReduced ? undefined : `translate3d(${mouse.x * 8}px, ${mouse.y * 8}px, 0)`,
        }}
      >
        <svg viewBox="0 0 560 360" fill="none" className="w-full h-full">
          {/* Plane path */}
          <path
            ref={planeRef}
            d={PLANE_PATH}
            stroke="#0d9488"
            strokeWidth="1.2"
            strokeDasharray="5 7"
            strokeOpacity="0.4"
          />
          <g transform={`translate(${planePose.x}, ${planePose.y}) rotate(${planePose.angle})`}>
            <path d="M-7 -3.5 L7 0 L-7 3.5 L-4.5 0 Z" fill="#0d9488" />
          </g>

          {/* Main route path (morphs when Ajmer drops at t=6s) */}
          <m.path
            ref={routeRef}
            d={ajmerVisible ? ROUTE_PATH_WITH_AJMER : ROUTE_PATH_BEFORE}
            stroke="#0d9488"
            strokeWidth="2"
            strokeDasharray="6 6"
            strokeLinecap="round"
            pathLength={1}
            strokeDashoffset={1 - drawProgress}
            transition={{ duration: 0.4, ease: 'easeOut' }}
          />

          {/* Moving vehicle oriented along path tangent */}
          {t >= 2.5 && (
            <g transform={`translate(${vehiclePose.x}, ${vehiclePose.y}) rotate(${vehiclePose.angle})`}>
              <rect
                x="-8"
                y="-5"
                width="16"
                height="10"
                rx="3"
                fill={activeLeg === 'car' ? '#c25e1a' : '#0d9488'}
              />
            </g>
          )}

          {/* Settlement arrows 12.5s - 14s */}
          {arrowsProgress > 0 && (
            <g stroke="#0d9488" strokeWidth="1.5" strokeOpacity={arrowsProgress * 0.7}>
              <line x1="225" y1="185" x2="70" y2="95" strokeDasharray="3 3" />
              <line x1="385" y1="155" x2="70" y2="95" strokeDasharray="3 3" />
              <line x1="500" y1="285" x2="70" y2="95" strokeDasharray="3 3" />
            </g>
          )}

          {/* Route Pins */}
          {PINS.map((pin) => (
            <g key={pin.name} opacity={t >= pin.at || prefersReduced ? 1 : 0}>
              <circle cx={pin.x} cy={pin.y} r="4.5" fill="#0d9488" stroke="#ffffff" strokeWidth="1.5" />
            </g>
          ))}

          {/* Ajmer pin drops at 6.0s */}
          {ajmerVisible && (
            <g>
              <circle cx="312" cy="208" r="5" fill="#c25e1a" stroke="#ffffff" strokeWidth="1.5" />
            </g>
          )}

          {/* Neha avatar ring pulse at 8.0s */}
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
