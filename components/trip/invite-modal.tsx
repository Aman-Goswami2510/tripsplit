'use client';

import * as React from 'react';
import Image from 'next/image';
import QRCode from 'qrcode';
import { Copy, Share2, RefreshCw, Check, MessageCircle } from 'lucide-react';
import type { Trip } from '@/lib/supabase/types';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { SheetDialog } from '@/components/ui/dialog';
import { useToast } from '@/components/providers';

interface InviteModalProps {
  open: boolean;
  onClose: () => void;
  trip: Trip;
  isAdmin: boolean;
  onUpdated: () => void;
}

export function InviteModal({ open, onClose, trip, isAdmin, onUpdated }: InviteModalProps) {
  const { toast } = useToast();
  const [qrUrl, setQrUrl] = React.useState<string>('');
  const [copied, setCopied] = React.useState<'code' | 'link' | null>(null);
  const [regenerating, setRegenerating] = React.useState(false);

  const shareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/join/${trip.join_code}`
      : `/join/${trip.join_code}`;

  React.useEffect(() => {
    if (!open) return;
    QRCode.toDataURL(shareUrl, { width: 200, margin: 2 })
      .then(setQrUrl)
      .catch(() => setQrUrl(''));
  }, [open, shareUrl]);

  const copyText = async (text: string, kind: 'code' | 'link') => {
    await navigator.clipboard.writeText(text);
    setCopied(kind);
    toast(kind === 'code' ? 'Join code copied!' : 'Invite link copied!', 'success');
    setTimeout(() => setCopied(null), 2000);
  };

  const handleWebShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Join ${trip.name} on TripSplit`,
          text: `Join our trip "${trip.name}" (${trip.origin} → ${trip.destination}) with code ${trip.join_code}:`,
          url: shareUrl,
        });
      } catch {
        // Cancelled
      }
    } else {
      copyText(shareUrl, 'link');
    }
  };

  const handleWhatsApp = () => {
    const msg = encodeURIComponent(
      `Join our trip "${trip.name}" (${trip.origin} → ${trip.destination}) on TripSplit!\nCode: ${trip.join_code}\nLink: ${shareUrl}`
    );
    window.open(`https://wa.me/?text=${msg}`, '_blank', 'noopener,noreferrer');
  };

  const handleRegenerate = async () => {
    setRegenerating(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.rpc('regenerate_join_code', { p_trip_id: trip.id });
      if (error) throw error;
      toast('Join code regenerated', 'success');
      onUpdated();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to regenerate code', 'error');
    } finally {
      setRegenerating(false);
    }
  };

  return (
    <SheetDialog
      open={open}
      onClose={onClose}
      title="Invite friends to this trip"
      description="Anyone with this link or code joins from today onwards (their joined_at is recorded automatically)."
    >
      <div className="space-y-5">
        <div className="flex flex-col items-center justify-center rounded-2xl border border-border bg-muted/40 p-5">
          {qrUrl && (
            <Image
              src={qrUrl}
              alt={`QR code to join ${trip.name}`}
              width={176}
              height={176}
              unoptimized
              className="h-44 w-44 rounded-xl border border-border bg-white p-2"
            />
          )}
          <div className="mt-4 flex items-center gap-2">
            <span className="font-mono text-2xl font-extrabold tracking-[0.2em] text-primary">
              {trip.join_code}
            </span>
            <Button
              size="sm"
              variant="outline"
              onClick={() => copyText(trip.join_code, 'code')}
              aria-label="Copy join code"
            >
              {copied === 'code' ? (
                <Check className="h-4 w-4 text-emerald-600" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
              Copy code
            </Button>
          </div>
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-border bg-muted/30 px-3 py-2">
          <span className="flex-1 truncate font-mono text-xs text-muted-foreground">
            {shareUrl}
          </span>
          <Button size="sm" variant="ghost" onClick={() => copyText(shareUrl, 'link')}>
            {copied === 'link' ? (
              <Check className="h-4 w-4 text-emerald-600" />
            ) : (
              <Copy className="h-4 w-4" />
            )}
          </Button>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <Button variant="outline" onClick={handleWhatsApp}>
            <MessageCircle className="h-4 w-4 text-emerald-600" />
            WhatsApp
          </Button>
          <Button onClick={handleWebShare}>
            <Share2 className="h-4 w-4" />
            Share Link
          </Button>
        </div>

        {isAdmin && (
          <div className="pt-2 border-t border-border flex justify-between items-center">
            <span className="text-xs text-muted-foreground">Need to invalidate old invites?</span>
            <Button size="sm" variant="ghost" onClick={handleRegenerate} disabled={regenerating}>
              <RefreshCw className={`h-3.5 w-3.5 ${regenerating ? 'animate-spin' : ''}`} />
              Regenerate code
            </Button>
          </div>
        )}
      </div>
    </SheetDialog>
  );
}
