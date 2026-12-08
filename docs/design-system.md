# TripSplit Design System

## 1. Colour Tokens (10-Step Tinted Cool-Slate Neutrals + Teal Primary)

### Light Mode

- **Background**: `#f6f7f5` (warm-neutral canvas)
- **Surface (Card)**: `#ffffff`
- **Muted Surface**: `#eef1ef`
- **Hairline Border**: `#dfe4e1`
- **Primary Accent (Teal)**: `#0d9488` (hover `#0f766e`)
- **Secondary Highlight (Warm Sand/Amber)**: `#c25e1a` (used sparingly on late-joiner chip & route highlight)
- **Positive Money**: `#15803d` on `rgba(21, 128, 61, 0.09)`
- **Negative Money**: `#b4412f` on `rgba(180, 65, 47, 0.09)`

### Dark Mode (Designed independently, elevated surfaces lighten with depth)

- **Background**: `#091119`
- **Elevated Surface 1 (Card)**: `#101b26`
- **Elevated Surface 2 (Raised)**: `#162432`
- **Soft Border**: `rgba(255, 255, 255, 0.09)`
- **Primary Accent (Desaturated Teal)**: `#2dd4bf`
- **Positive Money**: `#4ade80` on `rgba(74, 222, 128, 0.12)`
- **Negative Money**: `#f87171` on `rgba(248, 113, 113, 0.12)`

## 2. Typography

- **Font Family**: `Plus Jakarta Sans` (`next/font/google`, `display: 'swap'`, `adjustFontFallback: true`)
- **Headings**: `text-wrap: balance`, weight `700`, tight tracking `-0.02em`
- **Body**: `16px / 1.6`, `text-wrap: pretty`
- **Money**: `font-variant-numeric: tabular-nums`, thin space after `₹` (`₹\u2009`), proper minus `−` (`U+2212`)

## 3. Spacing & Radius Scale (4px Base Grid)

- **Inputs & Chips**: `8px` (`rounded-lg`)
- **Buttons**: `12px` (`rounded-xl`)
- **Cards & Sheets**: `16px` (`rounded-2xl`)
- **Hero Live-Trip Card**: `24px` (`rounded-3xl`)

## 4. Elevation & Restrained Glassmorphism

- **Flat**: `1px` hairline border, no shadow
- **Raised**: `0 1px 2px rgba(13, 61, 56, 0.06)`
- **Floating (`.glass`)**: `blur(16px) saturate(140%)`, `inset 0 1px 0 rgba(255,255,255,0.7)`, `0 12px 32px rgba(13, 61, 56, 0.08)` (used ONLY on sticky header, hero card, create/join card, mobile tab bar)
- **Overlay (`.glass-strong`)**: `blur(20px) saturate(150%)` (used ONLY on sheets, modals, toasts)
- **Fallback**: Solid `var(--card)` when `backdrop-filter` is unsupported or `prefers-reduced-transparency: reduce` is set.

## 5. Motion Tokens (`/lib/motion.ts`)

- **Durations**: `instant` 90ms, `fast` 160ms, `base` 240ms, `slow` 400ms, `scene` 700ms
- **Easings**: `standard [0.2, 0, 0, 1]`, `enter [0, 0, 0, 1]`, `exit [0.3, 0, 1, 1]`
- **Physical Spring**: `{ stiffness: 380, damping: 32, mass: 0.9 }`
- **Accessibility**: Global `<LazyMotion features={domAnimation}>` + `<MotionConfig reducedMotion="user">`; ambient loops pause when `document.hidden` is true or offscreen.
