import type {
  CurrencyCode,
  ExpenseCategory,
  ExpenseStatus,
  MemberRole,
  SplitType,
} from '@/lib/finance/types';
import type { TravelMode } from '@/lib/route/geo';

export interface Profile {
  id: string;
  display_name: string;
  avatar_color: string;
  created_at: string;
  updated_at: string;
}

export interface Trip {
  id: string;
  name: string;
  origin: string;
  destination: string;
  start_date: string;
  end_date: string;
  base_currency: CurrencyCode;
  join_code: string;
  status: 'active' | 'closed';
  closed_at: string | null;
  created_by: string;
  created_at: string;
  version: number;
}

export interface TripMember {
  id: string;
  trip_id: string;
  user_id: string | null;
  display_name: string;
  role: MemberRole;
  joined_at: string;
  left_at: string | null;
  is_demo: boolean;
}

export interface TripStop {
  id: string;
  trip_id: string;
  position: number;
  name: string;
  lat: number | null;
  lng: number | null;
  arrival_at: string | null;
  departure_at: string | null;
  stay_minutes: number | null;
  notes: string;
  arrive_mode: TravelMode | null;
  version: number;
}

export interface ExpenseParticipantRow {
  expense_id: string;
  member_id: string;
  share_minor: number;
  explicit_override: boolean;
}

export interface TripExpense {
  id: string;
  trip_id: string;
  title: string;
  amount_minor: number;
  category: ExpenseCategory;
  expense_at: string;
  paid_by: string;
  split_type: SplitType;
  is_fixed: boolean;
  status: ExpenseStatus;
  stop_id: string | null;
  notes: string;
  receipt_path: string | null;
  created_by: string;
  updated_at: string;
  version: number;
  expense_participants?: ExpenseParticipantRow[];
}

export interface SettlementRow {
  id: string;
  trip_id: string;
  from_member: string;
  to_member: string;
  amount_minor: number;
  settled: boolean;
  settled_at: string | null;
}

export interface ActivityLogRow {
  id: string;
  trip_id: string;
  actor_member_id: string | null;
  action: string;
  entity: string;
  entity_id: string | null;
  payload: Record<string, unknown>;
  created_at: string;
}
