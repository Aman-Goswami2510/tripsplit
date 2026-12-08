'use client';

import * as React from 'react';
import {
  Shield,
  UserMinus,
  UserCheck,
  History,
  UserPlus,
  Settings,
} from 'lucide-react';
import { getTripDayNumber } from '@/lib/finance';
import type { ActivityLogRow, Trip, TripMember } from '@/lib/supabase/types';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { SheetDialog } from '@/components/ui/dialog';
import { useToast } from '@/components/providers';

interface MembersTabProps {
  trip: Trip;
  members: TripMember[];
  activities: ActivityLogRow[];
  currentMember: TripMember | null;
  onRefresh: () => void;
  onOpenInvite: () => void;
}

export function MembersTab({
  trip,
  members,
  activities,
  currentMember,
  onRefresh,
  onOpenInvite,
}: MembersTabProps) {
  const { toast } = useToast();
  const isAdmin = currentMember?.role === 'admin';
  const isClosed = trip.status === 'closed';

  const [leavingMember, setLeavingMember] = React.useState<TripMember | null>(null);
  const [leaveDateLocal, setLeaveDateLocal] = React.useState(() => {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
      d.getHours()
    )}:${pad(d.getMinutes())}`;
  });

  const [editTripOpen, setEditTripOpen] = React.useState(false);
  const [tripName, setTripName] = React.useState(trip.name);

  const memberMap = React.useMemo(
    () => new Map(members.map((m) => [m.id, m])),
    [members]
  );

  const handleToggleRole = async (m: TripMember) => {
    const nextRole = m.role === 'admin' ? 'member' : 'admin';
    try {
      const supabase = createClient();
      const { error } = await supabase.rpc('update_member_role', {
        p_member_id: m.id,
        p_role: nextRole,
      });
      if (error) throw error;
      toast(`${m.display_name} is now ${nextRole}`, 'success');
      onRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not change role', 'error');
    }
  };

  const handleMarkLeft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!leavingMember) return;
    try {
      const supabase = createClient();
      const { error } = await supabase.rpc('mark_member_left', {
        p_member_id: leavingMember.id,
        p_left_at: new Date(leaveDateLocal).toISOString(),
      });
      if (error) throw error;
      toast(`${leavingMember.display_name} marked as left`, 'success');
      setLeavingMember(null);
      onRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to mark member left', 'error');
    }
  };

  const handleReactivate = async (m: TripMember) => {
    try {
      const supabase = createClient();
      const { error } = await supabase.rpc('reactivate_member', { p_member_id: m.id });
      if (error) throw error;
      toast(`${m.display_name} reactivated`, 'success');
      onRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to reactivate member', 'error');
    }
  };

  const handleUpdateTripName = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from('trips')
        .update({ name: tripName.trim(), version: trip.version + 1 })
        .eq('id', trip.id)
        .eq('version', trip.version);
      if (error) throw error;
      toast('Trip updated', 'success');
      setEditTripOpen(false);
      onRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to update trip', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold tracking-tight">Members ({members.length})</h2>
          <p className="text-xs text-muted-foreground">
            Join dates &amp; leave times automatically control expense eligibility.
          </p>
        </div>
        <div className="flex gap-2">
          {isAdmin && !isClosed && (
            <Button size="sm" variant="outline" onClick={() => setEditTripOpen(true)}>
              <Settings className="h-4 w-4" /> Edit trip
            </Button>
          )}
          <Button size="sm" onClick={onOpenInvite}>
            <UserPlus className="h-4 w-4" /> Invite
          </Button>
        </div>
      </div>

      {/* Member List */}
      <div className="space-y-2.5">
        {members.map((m) => {
          const joinedDay = getTripDayNumber(m.joined_at, trip.start_date);
          const leftDay = m.left_at ? getTripDayNumber(m.left_at, trip.start_date) : null;

          return (
            <Card key={m.id}>
              <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm">{m.display_name}</span>
                    {m.id === currentMember?.id && <Badge variant="default">You</Badge>}
                    <Badge variant={m.role === 'admin' ? 'warning' : 'secondary'}>
                      {m.role}
                    </Badge>
                    {leftDay !== null && (
                      <Badge variant="destructive">Left Day {leftDay}</Badge>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Joined Day {joinedDay}
                  </p>
                </div>

                {isAdmin && !isClosed && (
                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleToggleRole(m)}
                    >
                      <Shield className="h-3.5 w-3.5" />
                      {m.role === 'admin' ? 'Demote' : 'Make Admin'}
                    </Button>
                    {m.left_at === null ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setLeavingMember(m)}
                      >
                        <UserMinus className="h-3.5 w-3.5 text-destructive" />
                        Mark left
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleReactivate(m)}
                      >
                        <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
                        Reactivate
                      </Button>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Activity Feed */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <History className="h-4 w-4 text-primary" />
            Activity Feed
          </CardTitle>
        </CardHeader>
        <CardContent>
          {activities.length === 0 ? (
            <p className="text-xs text-muted-foreground">No activity recorded yet.</p>
          ) : (
            <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
              {activities.map((a) => {
                const actor = a.actor_member_id
                  ? memberMap.get(a.actor_member_id)?.display_name ?? 'Member'
                  : 'System';
                return (
                  <div
                    key={a.id}
                    className="flex items-start justify-between gap-3 border-b border-border/60 pb-2 text-xs last:border-0"
                  >
                    <div>
                      <span className="font-semibold">{actor}</span>{' '}
                      <span className="text-muted-foreground">
                        {formatActivityLabel(a.action, a.payload)}
                      </span>
                    </div>
                    <span className="text-[11px] text-muted-foreground shrink-0">
                      {new Date(a.created_at).toLocaleTimeString('en-IN', {
                        timeZone: 'Asia/Kolkata',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Mark Left Modal */}
      <SheetDialog
        open={Boolean(leavingMember)}
        onClose={() => setLeavingMember(null)}
        title={`Mark ${leavingMember?.display_name} as left`}
        description="Expenses at or after this date/time will automatically exclude them."
      >
        <form onSubmit={handleMarkLeft} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="leave-dt" className="text-xs font-semibold">
              Departure Date &amp; Time
            </label>
            <Input
              id="leave-dt"
              type="datetime-local"
              value={leaveDateLocal}
              onChange={(e) => setLeaveDateLocal(e.target.value)}
              required
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setLeavingMember(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="destructive">
              Confirm Leave
            </Button>
          </div>
        </form>
      </SheetDialog>

      {/* Edit Trip Name Modal */}
      <SheetDialog
        open={editTripOpen}
        onClose={() => setEditTripOpen(false)}
        title="Edit Trip Settings"
      >
        <form onSubmit={handleUpdateTripName} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="edit-trip-name" className="text-xs font-semibold">
              Trip Name
            </label>
            <Input
              id="edit-trip-name"
              value={tripName}
              onChange={(e) => setTripName(e.target.value)}
              required
            />
          </div>
          <Button type="submit" className="w-full">
            Save Changes
          </Button>
        </form>
      </SheetDialog>
    </div>
  );
}

function formatActivityLabel(action: string, payload: Record<string, unknown>): string {
  switch (action) {
    case 'trip_created':
      return `created trip "${payload.name ?? ''}"`;
    case 'member_joined':
      return `joined on Day ${payload.day ?? '?'}`;
    case 'member_left':
      return `marked ${payload.display_name ?? 'member'} as left`;
    case 'member_reactivated':
      return `reactivated ${payload.display_name ?? 'member'}`;
    case 'expense_added':
      return `added expense "${payload.title ?? ''}"`;
    case 'expense_updated':
      return `updated expense "${payload.title ?? ''}"`;
    case 'expense_deleted':
      return `deleted expense "${payload.title ?? ''}"`;
    case 'stop_inserted':
      return `added stop "${payload.name ?? ''}"`;
    case 'stops_reordered':
      return 'reordered route stops';
    case 'trip_closed':
      return 'closed the trip & generated settlement plan';
    case 'trip_reopened':
      return 'reopened the trip';
    default:
      return action.replace(/_/g, ' ');
  }
}
