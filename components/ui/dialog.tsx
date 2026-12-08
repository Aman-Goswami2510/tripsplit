'use client';

import * as React from 'react';
import { AnimatePresence, m } from 'motion/react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { MOTION_DURATION, MOTION_EASE, PHYSICAL_SPRING } from '@/lib/motion';

interface SheetDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  maxWidthClass?: string;
}

export function SheetDialog({
  open,
  onClose,
  title,
  description,
  children,
  maxWidthClass = 'sm:max-w-lg',
}: SheetDialogProps) {
  React.useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="dialog-title"
        >
          <m.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: MOTION_DURATION.fast, ease: MOTION_EASE.standard }}
            className="fixed inset-0 bg-slate-950/45 backdrop-blur-xs"
            onClick={onClose}
          />
          <m.div
            initial={{ opacity: 0, y: 28, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.98 }}
            transition={PHYSICAL_SPRING}
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.35 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 90 || info.velocity.y > 400) {
                onClose();
              }
            }}
            className={cn(
              'glass-strong relative z-10 flex max-h-[92vh] w-full flex-col rounded-t-2xl text-card-foreground sm:rounded-2xl overscroll-contain',
              maxWidthClass
            )}
          >
            <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-border sm:hidden" />
            <div className="flex items-start justify-between border-b border-border px-5 py-4">
              <div>
                <h2 id="dialog-title" className="text-lg font-bold tracking-[-0.01em]">
                  {title}
                </h2>
                {description && (
                  <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close dialog"
                className="min-h-[44px] min-w-[44px] -mr-2 -mt-2 flex items-center justify-center rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
              >
                <X className="h-5 w-5" strokeWidth={1.75} />
              </button>
            </div>
            <div className="overflow-y-auto px-5 py-4 overscroll-contain">{children}</div>
          </m.div>
        </div>
      )}
    </AnimatePresence>
  );
}
