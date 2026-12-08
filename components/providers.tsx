'use client';

import * as React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig, AnimatePresence, motion } from 'motion/react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { cn } from '@/lib/utils';

type ToastType = 'success' | 'error' | 'info';

interface ToastItem {
  id: string;
  message: string;
  type: ToastType;
}

interface ToastContextValue {
  toast: (message: string, type?: ToastType) => void;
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
      saved === 'dark' ||
      (!saved && window.matchMedia('(prefers-color-scheme: dark)').matches);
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

  const toast = React.useCallback((message: string, type: ToastType = 'info') => {
    const id = Math.random().toString(36).slice(2);
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3500);
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <QueryClientProvider client={queryClient}>
        <ThemeContext.Provider value={{ dark, toggleTheme }}>
          <ToastContext.Provider value={{ toast }}>
            {children}
            <div
              aria-live="polite"
              className="fixed bottom-20 right-4 z-50 flex flex-col gap-2 sm:bottom-5"
            >
              <AnimatePresence initial={false}>
                {toasts.map((t) => (
                  <motion.div
                    key={t.id}
                    initial={{ opacity: 0, y: 16, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 8, scale: 0.96 }}
                    transition={{ duration: 0.2 }}
                    className={cn(
                      'flex items-center gap-2.5 rounded-2xl border px-4 py-3 text-sm font-medium shadow-lg backdrop-blur-md',
                      t.type === 'success' &&
                        'border-emerald-500/30 bg-emerald-50/95 text-emerald-900 dark:bg-emerald-950/95 dark:text-emerald-100',
                      t.type === 'error' &&
                        'border-red-500/30 bg-red-50/95 text-red-900 dark:bg-red-950/95 dark:text-red-100',
                      t.type === 'info' &&
                        'border-border bg-card/95 text-card-foreground'
                    )}
                  >
                    {t.type === 'success' && <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />}
                    {t.type === 'error' && <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />}
                    {t.type === 'info' && <Info className="h-4 w-4 text-primary shrink-0" />}
                    <span>{t.message}</span>
                    <button
                      type="button"
                      onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
                      aria-label="Dismiss notification"
                      className="ml-1 opacity-60 hover:opacity-100 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          </ToastContext.Provider>
        </ThemeContext.Provider>
      </QueryClientProvider>
    </MotionConfig>
  );
}
