export const MOTION_DURATION = {
  instant: 0.09,
  fast: 0.16,
  base: 0.24,
  slow: 0.4,
  scene: 0.7,
} as const;

export const MOTION_EASE = {
  standard: [0.2, 0, 0, 1] as const,
  enter: [0, 0, 0, 1] as const,
  exit: [0.3, 0, 1, 1] as const,
};

export const PHYSICAL_SPRING = {
  type: 'spring' as const,
  stiffness: 380,
  damping: 32,
  mass: 0.9,
};

export function staggerDelay(index: number, step = 0.04, maxItems = 8): number {
  return Math.min(index, maxItems - 1) * step;
}

export const SCROLL_REVEAL = {
  initial: { opacity: 0, y: 8 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, amount: 0.2 },
  transition: { duration: MOTION_DURATION.base, ease: MOTION_EASE.enter },
} as const;
