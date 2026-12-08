export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP' | 'AED' | 'JPY';

export type ExpenseCategory =
  | 'stay'
  | 'food'
  | 'transport'
  | 'activities'
  | 'shopping'
  | 'other';

export type SplitType = 'equal' | 'exact' | 'percent' | 'shares';
export type ExpenseStatus = 'planned' | 'confirmed';
export type MemberRole = 'admin' | 'member';

export interface FinanceMember {
  id: string;
  display_name: string;
  role: MemberRole;
  joined_at: string;
  left_at: string | null;
}

export interface FinanceParticipant {
  member_id: string;
  share_minor: number;
  explicit_override: boolean;
}

export interface FinanceExpense {
  id: string;
  title: string;
  amount_minor: number;
  category: ExpenseCategory;
  expense_at: string;
  paid_by: string;
  split_type: SplitType;
  is_fixed: boolean;
  status: ExpenseStatus;
  participants: FinanceParticipant[];
}

export interface MemberBalance {
  member_id: string;
  display_name: string;
  paid_minor: number;
  consumed_minor: number;
  net_minor: number;
}

export interface SettlementTransfer {
  from: string;
  to: string;
  amount_minor: number;
}
