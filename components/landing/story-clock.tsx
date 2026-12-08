'use client';

import * as React from 'react';
import { useReducedMotion } from 'motion/react';

const LOOP_SECONDS = 14;
const BEAT_TIMES = [0, 2.5, 4.0, 6.0, 8.0, 10.0, 12.5];

type TickListener = (t: number) => void;

interface StoryClockContextValue {
  beatTime: number;
  prefersReduced: boolean;
  subscribe: (fn: TickListener) => () => void;
}

const StoryClockContext = React.createContext<StoryClockContextValue>({
  beatTime: 12.5,
  prefersReduced: false,
  subscribe: () => () => {},
});

export function useStoryClock() {
  return React.useContext(StoryClockContext);
}

function getBeatTime(t: number): number {
  let beat = 0;
  for (const bt of BEAT_TIMES) {
    if (t >= bt) beat = bt;
  }
  return beat;
}

export function StoryClockProvider({ children }: { children: React.ReactNode }) {
  const prefersReduced = Boolean(useReducedMotion());
  const [beatTime, setBeatTime] = React.useState(12.5);
  const containerRef = React.useRef<HTMLDivElement>(null);
  const listenersRef = React.useRef<Set<TickListener>>(new Set());

  const subscribe = React.useCallback((fn: TickListener) => {
    listenersRef.current.add(fn);
    return () => {
      listenersRef.current.delete(fn);
    };
  }, []);

  React.useEffect(() => {
    if (prefersReduced) {
      queueMicrotask(() => setBeatTime(12.5));
      return;
    }

    const isDesktop = window.matchMedia('(min-width: 1024px)').matches;
    let raf = 0;
    let timer = 0;
    let lastNow = performance.now();
    let elapsed = 2.6;
    let lastBeat = getBeatTime(elapsed);
    queueMicrotask(() => setBeatTime(lastBeat));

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

    if (!isDesktop) {
      // On mobile, advance story beats cleanly every 3.5s with 0 rAF cost
      timer = window.setInterval(() => {
        if (!visible || !inViewport) return;
        elapsed = (elapsed + 2.5) % LOOP_SECONDS;
        const nextBeat = getBeatTime(elapsed);
        if (nextBeat !== lastBeat) {
          lastBeat = nextBeat;
          setBeatTime(nextBeat);
        }
      }, 3500);
    } else {
      const tick = (now: number) => {
        if (visible && inViewport) {
          const dt = Math.min(0.1, (now - lastNow) / 1000);
          elapsed = (elapsed + dt) % LOOP_SECONDS;
          listenersRef.current.forEach((fn) => fn(elapsed));

          const nextBeat = getBeatTime(elapsed);
          if (nextBeat !== lastBeat) {
            lastBeat = nextBeat;
            setBeatTime(nextBeat);
          }
        }
        lastNow = now;
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }

    return () => {
      if (raf) cancelAnimationFrame(raf);
      if (timer) clearInterval(timer);
      document.removeEventListener('visibilitychange', onVis);
      observer.disconnect();
    };
  }, [prefersReduced]);

  return (
    <StoryClockContext.Provider value={{ beatTime, prefersReduced, subscribe }}>
      <div ref={containerRef}>{children}</div>
    </StoryClockContext.Provider>
  );
}
