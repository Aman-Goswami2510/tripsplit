'use client';

import Link from 'next/link';
import { AlertCircle, RefreshCw, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-6 text-center">
      <div className="rounded-2xl border border-border bg-card p-8 max-w-md w-full space-y-4 elev-raised">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-destructive/10 text-destructive">
          <AlertCircle className="h-6 w-6" strokeWidth={1.75} />
        </div>
        <h2 className="text-xl font-bold tracking-[-0.02em]">Couldn&apos;t load this view</h2>
        <p className="text-sm text-muted-foreground">
          {error.message ||
            "Your connection may have dropped or the request timed out. Your saved trip data is safe — try reloading."}
        </p>
        <div className="flex items-center justify-center gap-2.5 pt-1">
          <Button onClick={reset}>
            <RefreshCw className="h-4 w-4" strokeWidth={1.75} /> Try again
          </Button>
          <Link href="/">
            <Button variant="outline">
              <ArrowLeft className="h-4 w-4" strokeWidth={1.75} /> Home
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
