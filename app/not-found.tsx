import Link from 'next/link';
import { Compass, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function NotFoundPage() {
  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col items-center justify-center p-6 text-center">
      <div className="rounded-2xl border border-border bg-card p-8 max-w-md w-full space-y-4 elev-raised">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Compass className="h-6 w-6" strokeWidth={1.75} />
        </div>
        <h1 className="text-xl font-bold tracking-[-0.02em]">This route doesn&apos;t exist</h1>
        <p className="text-sm text-muted-foreground">
          The trip link may have expired or been mistyped. Check the 6-character join code or start
          a fresh trip from the home page.
        </p>
        <Link href="/" className="inline-block">
          <Button>
            <ArrowLeft className="h-4 w-4" strokeWidth={1.75} /> Back to TripSplit
          </Button>
        </Link>
      </div>
    </div>
  );
}
