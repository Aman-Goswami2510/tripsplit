'use client';

import * as React from 'react';
import { useReducedMotion } from 'motion/react';

const LOOP_SECONDS = 14;

interface StoryClockContextValue {
  /** Current time in seconds within [0, 14) */
  t: number;
  prefersReduced: boolean;
}

const StoryClockContext = React.createContext<StoryClockContextValue>({
  t: 11.5,
  prefersReduced: false,
});

export function useStoryClock() {
  return React.useContext(StoryClockContext);
}

export function StoryClockProvider({ children }: { children: React.ReactNode }) {
  const prefersReduced = Boolean(useReducedMotion());
  // Static reduced-motion frame shows the complete story at 11.5s
  const [t, setT] = React.useState(11.5);
  const containerRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (prefersReduced) {
      queueMicrotask(() => setT(11.5));
      return;
    }

    let raf = 0;
    let lastNow = performance.now();
    let elapsed = 2.6; // start right as route finishes drawing
    let visible = true;
    let inViewport = true;

    const onVis = () => {
      visible = !document.hidden;
      lastNow = performance.now();
    };
    document.addEventListener('visibilitychange', onVis);

    const observer = new IntersectionObserver(
      (entries) => {
        inViewport = entries[0]?.isIntersecting ?? true;
        lastNow = performance.now();
      },
      { threshold: 0.05 }
    );
    if (containerRef.current) observer.observe(containerRef.current);

    let lastCommit = 0;
    const tick = (now: number) => {
      if (visible && inViewport) {
        const dt = Math.min(0.1, (now - lastNow) / 1000);
        elapsed = (elapsed + dt) % LOOP_SECONDS;
        // Update React state at ~20fps (50ms) for smooth UI sync without excess renders
        if (now - lastCommit > 50) {
          lastCommit = now;
          setT(elapsed);
        }
      }
      lastNow = now;
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVis);
      observer.disconnect();
    };
  }, [prefersReduced]);

  return (
    <StoryClockContext.Provider value={{ t, prefersReduced }}>
      <div ref={containerRef}>{children}</div>
    </StoryClockContext.Provider>
  );
}
