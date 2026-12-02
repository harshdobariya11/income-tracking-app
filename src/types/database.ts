export type TransactionType = 'income' | 'expense';

export interface Employer {
  id: string;
  user_id: string;
  name: string;
  default_hourly_rate: number | null;
  color: string;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
}

export interface Category {
  id: string;
  user_id: string;
  name: string;
  type: TransactionType;
  color: string;
  is_archived: boolean;
  created_at: string;
}

export interface Transaction {
  id: string;
  user_id: string;
  type: TransactionType;
  transaction_date: string; // YYYY-MM-DD
  employer_id: string | null;
  category_id: string | null;
  amount: number;
  hours_worked: number | null;
  shift_start: string | null; // HH:MM:SS or HH:MM
  shift_end: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface UserSettings {
  user_id: string;
  timezone: string;
  reminder_enabled: boolean;
  reminder_time: string; // HH:MM:SS
  allow_future_dates: boolean;
  fortnight_anchor_date: string; // YYYY-MM-DD
  last_reminded_date: string | null;
  created_at: string;
  updated_at: string;
}

export interface PushSubscriptionRow {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  user_agent: string | null;
  created_at: string;
  updated_at: string;
}

export interface TransactionInput {
  type?: TransactionType;
  transaction_date: string;
  employer_id: string | null;
  category_id?: string | null;
  amount: number;
  hours_worked: number | null;
  shift_start: string | null;
  shift_end: string | null;
  notes: string | null;
}

export interface EmployerInput {
  name: string;
  default_hourly_rate: number | null;
  color: string;
  is_archived?: boolean;
}
