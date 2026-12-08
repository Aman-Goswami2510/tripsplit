'use client';

import * as React from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Compass, Users, ArrowRight } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import {
  ensureAnonymousSession,
  getStoredDisplayName,
  setStoredDisplayName,
} from '@/lib/supabase/auth';
import type { Trip } from '@/lib/supabase/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/providers';

export default function JoinByCodePage() {
  return (
    <React.Suspense fallback={<div className="min-h-screen bg-background" />}>
      <JoinByCodeInner />
    </React.Suspense>
  );
}

function JoinByCodeInner() {
  const params = useParams<{ code: string }>();
  const router = useRouter();
  const { toast } = useToast();
  const code = (params?.code ?? '').toUpperCase();

  const [displayName, setDisplayName] = React.useState('');
  const [joining, setJoining] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    queueMicrotask(() => setDisplayName(getStoredDisplayName()));
  }, []);

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = displayName.trim();
    if (!clean) {
      toast('Enter your name first', 'error');
      return;
    }
    setStoredDisplayName(clean);
    setJoining(true);
    setErrorMsg(null);
    try {
      await ensureAnonymousSession(clean);
      const supabase = createClient();
      const { data, error } = await supabase.rpc('join_trip', {
        p_join_code: code,
        p_display_name: clean,
      });
      if (error) throw error;
      const tripId = (data as { trip: Trip }).trip.id;
      toast('Joined trip', 'success');
      router.replace(`/trip/${tripId}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Couldn’t join this trip. Check the code.';
      setErrorMsg(msg);
      toast(msg, 'error');
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="glass w-full max-w-md rounded-2xl p-6 space-y-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-primary mb-2">
            <Compass className="h-5 w-5" strokeWidth={1.75} />
            <span className="font-bold tracking-[-0.02em]">TripSplit</span>
          </div>
          <h1 className="flex items-center gap-2 text-xl font-bold tracking-[-0.02em]">
            <Users className="h-5 w-5 text-primary" strokeWidth={1.75} />
            Join Trip <span className="money-tabular text-primary">{code}</span>
          </h1>
          <p className="text-xs text-muted-foreground">
            Your join time is recorded automatically so earlier expenses stay untouched.
          </p>
        </div>

        <form onSubmit={handleJoin} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="join-name" className="text-xs font-semibold text-foreground">
              Your Display Name
            </label>
            <Input
              id="join-name"
              autoComplete="name"
              enterKeyHint="go"
              placeholder="e.g. Neha"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              required
              autoFocus
            />
          </div>
          {errorMsg && (
            <p className="rounded-lg bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive">
              {errorMsg}
            </p>
          )}
          <Button type="submit" className="w-full" size="lg" disabled={joining}>
            {joining ? 'Joining trip…' : 'Join Trip'}
            <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
          </Button>
        </form>
      </div>
    </div>
  );
}
