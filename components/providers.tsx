'use client';

import * as React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LazyMotion, domAnimation, MotionConfig, AnimatePresence, m } from 'motion/react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { MOTION_DURATION, MOTION_EASE } from '@/lib/motion';

type ToastType = 'success' | 'error' | 'info';

interface ToastAction {
  label: string;
  onClick: () => void;
}

interface ToastItem {
  id: string;
  message: string;
  type: ToastType;
  durationMs: number;
  action?: ToastAction;
}

interface ToastContextValue {
  toast: (message: string, type?: ToastType, action?: ToastAction, durationMs?: number) => void;
}

const ToastContext = React.createContext<ToastContextValue>({
  toast: () => {},
});

export function useToast() {
  return React.useContext(ToastContext);
}

interface ThemeContextValue {
  dark: boolean;
  toggleTheme: () => void;
}

const ThemeContext = React.createContext<ThemeContextValue>({
  dark: false,
  toggleTheme: () => {},
});

export function useTheme() {
  return React.useContext(ThemeContext);
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = React.useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 10_000,
            retry: 1,
          },
        },
      })
  );

  const [toasts, setToasts] = React.useState<ToastItem[]>([]);
  const [dark, setDark] = React.useState(false);

  React.useEffect(() => {
    const saved = localStorage.getItem('tripsplit_theme');
    const prefersDark =
      saved === 'dark' || (!saved && window.matchMedia('(prefers-color-scheme: dark)').matches);
    queueMicrotask(() => setDark(prefersDark));
    document.documentElement.classList.toggle('dark', prefersDark);

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }

    const onVisibility = () => {
      document.documentElement.classList.toggle('animations-paused', document.hidden);
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  const toggleTheme = React.useCallback(() => {
    setDark((prev) => {
      const next = !prev;
      document.documentElement.classList.toggle('dark', next);
      localStorage.setItem('tripsplit_theme', next ? 'dark' : 'light');
      return next;
    });
  }, []);

  const toast = React.useCallback(
    (message: string, type: ToastType = 'info', action?: ToastAction, durationMs?: number) => {
      const id = Math.random().toString(36).slice(2);
      const dur = durationMs ?? (action ? 6000 : 3500);
      setToasts((prev) => [...prev, { id, message, type, durationMs: dur, action }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, dur);
    },
    []
  );

  return (
    <LazyMotion features={domAnimation}>
      <MotionConfig reducedMotion="user">
        <QueryClientProvider client={queryClient}>
          <ThemeContext.Provider value={{ dark, toggleTheme }}>
            <ToastContext.Provider value={{ toast }}>
              {children}
              <div
                aria-live="polite"
                className="fixed bottom-20 right-4 z-50 flex flex-col gap-2 sm:bottom-5 max-w-sm"
              >
                <AnimatePresence initial={false}>
                  {toasts.map((t) => (
                    <m.div
                      key={t.id}
                      initial={{ opacity: 0, y: 12, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 8, scale: 0.97 }}
                      transition={{ duration: MOTION_DURATION.fast, ease: MOTION_EASE.enter }}
                      className={cn(
                        'glass-strong relative overflow-hidden flex items-center gap-2.5 rounded-xl px-4 py-3 text-sm font-medium',
                        t.type === 'success' && 'text-emerald-800 dark:text-emerald-200',
                        t.type === 'error' && 'text-red-800 dark:text-red-200',
                        t.type === 'info' && 'text-card-foreground'
                      )}
                    >
                      {t.type === 'success' && (
                        <CheckCircle2
                          className="h-4 w-4 text-emerald-600 shrink-0"
                          strokeWidth={1.75}
                        />
                      )}
                      {t.type === 'error' && (
                        <AlertCircle className="h-4 w-4 text-red-600 shrink-0" strokeWidth={1.75} />
                      )}
                      {t.type === 'info' && (
                        <Info className="h-4 w-4 text-primary shrink-0" strokeWidth={1.75} />
                      )}
                      <span className="flex-1">{t.message}</span>
                      {t.action && (
                        <button
                          type="button"
                          onClick={() => {
                            t.action?.onClick();
                            setToasts((prev) => prev.filter((x) => x.id !== t.id));
                          }}
                          className="rounded-lg bg-primary/15 px-2.5 py-1 text-xs font-bold text-primary hover:bg-primary/25 cursor-pointer"
                        >
                          {t.action.label}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
                        aria-label="Dismiss notification"
                        className="ml-1 opacity-60 hover:opacity-100 cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" strokeWidth={1.75} />
                      </button>
                      {t.action && (
                        <m.span
                          initial={{ scaleX: 1 }}
                          animate={{ scaleX: 0 }}
                          transition={{ duration: t.durationMs / 1000, ease: 'linear' }}
                          style={{ originX: 0 }}
                          className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary"
                        />
                      )}
                    </m.div>
                  ))}
                </AnimatePresence>
              </div>
            </ToastContext.Provider>
          </ThemeContext.Provider>
        </QueryClientProvider>
      </MotionConfig>
    </LazyMotion>
  );
}
