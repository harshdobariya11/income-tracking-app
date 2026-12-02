import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import type {
  Employer,
  EmployerInput,
  Transaction,
  TransactionInput,
  UserSettings,
} from '../types/database';

export function useIncomeData(userId: string | undefined) {
  const [employers, setEmployers] = useState<Employer[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchAll = useCallback(async () => {
    if (!userId) {
      setEmployers([]);
      setTransactions([]);
      setSettings(null);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const [empRes, txRes, settingsRes] = await Promise.all([
        supabase
          .from('employers')
          .select('*')
          .eq('user_id', userId)
          .order('is_archived', { ascending: true })
          .order('name', { ascending: true }),
        supabase
          .from('transactions')
          .select('*')
          .eq('user_id', userId)
          .eq('type', 'income')
          .order('transaction_date', { ascending: false })
          .order('created_at', { ascending: false }),
        supabase
          .from('user_settings')
          .select('*')
          .eq('user_id', userId)
          .maybeSingle(),
      ]);

      if (empRes.error) throw empRes.error;
      if (txRes.error) throw txRes.error;
      if (settingsRes.error) throw settingsRes.error;

      setEmployers(
        (empRes.data ?? []).map((e) => ({
          ...e,
          default_hourly_rate:
            e.default_hourly_rate != null ? Number(e.default_hourly_rate) : null,
        }))
      );

      setTransactions(
        (txRes.data ?? []).map((t) => ({
          ...t,
          amount: Number(t.amount),
          hours_worked: t.hours_worked != null ? Number(t.hours_worked) : null,
        }))
      );

      if (settingsRes.data) {
        setSettings(settingsRes.data);
      } else {
        // Auto-initialize settings row on first login
        const { data: created, error: createErr } = await supabase
          .from('user_settings')
          .insert({
            user_id: userId,
            timezone: 'Australia/Melbourne',
          })
          .select()
          .single();
        if (!createErr && created) {
          setSettings(created);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load data.');
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const employersMap = useMemo(() => {
    const map = new Map<string, Employer>();
    for (const emp of employers) {
      map.set(emp.id, emp);
    }
    return map;
  }, [employers]);

  const activeEmployers = useMemo(
    () => employers.filter((e) => !e.is_archived),
    [employers]
  );

  // --- Transaction CRUD ---
  const addTransaction = async (input: TransactionInput): Promise<Transaction> => {
    if (!userId) throw new Error('Not signed in');
    const { data, error: err } = await supabase
      .from('transactions')
      .insert({
        user_id: userId,
        type: input.type ?? 'income',
        transaction_date: input.transaction_date,
        employer_id: input.employer_id,
        category_id: input.category_id ?? null,
        amount: input.amount,
        hours_worked: input.hours_worked,
        shift_start: input.shift_start || null,
        shift_end: input.shift_end || null,
        notes: input.notes?.trim() || null,
      })
      .select()
      .single();

    if (err) throw err;
    const normalized: Transaction = {
      ...data,
      amount: Number(data.amount),
      hours_worked: data.hours_worked != null ? Number(data.hours_worked) : null,
    };
    setTransactions((prev) =>
      [normalized, ...prev].sort((a, b) =>
        b.transaction_date.localeCompare(a.transaction_date)
      )
    );
    return normalized;
  };

  const updateTransaction = async (
    id: string,
    input: TransactionInput
  ): Promise<Transaction> => {
    if (!userId) throw new Error('Not signed in');
    const { data, error: err } = await supabase
      .from('transactions')
      .update({
        transaction_date: input.transaction_date,
        employer_id: input.employer_id,
        category_id: input.category_id ?? null,
        amount: input.amount,
        hours_worked: input.hours_worked,
        shift_start: input.shift_start || null,
        shift_end: input.shift_end || null,
        notes: input.notes?.trim() || null,
      })
      .eq('id', id)
      .eq('user_id', userId)
      .select()
      .single();

    if (err) throw err;
    const normalized: Transaction = {
      ...data,
      amount: Number(data.amount),
      hours_worked: data.hours_worked != null ? Number(data.hours_worked) : null,
    };
    setTransactions((prev) =>
      prev
        .map((tx) => (tx.id === id ? normalized : tx))
        .sort((a, b) => b.transaction_date.localeCompare(a.transaction_date))
    );
    return normalized;
  };

  const deleteTransaction = async (id: string): Promise<void> => {
    if (!userId) throw new Error('Not signed in');
    const { error: err } = await supabase
      .from('transactions')
      .delete()
      .eq('id', id)
      .eq('user_id', userId);
    if (err) throw err;
    setTransactions((prev) => prev.filter((tx) => tx.id !== id));
  };

  // --- Employer CRUD ---
  const addEmployer = async (input: EmployerInput): Promise<Employer> => {
    if (!userId) throw new Error('Not signed in');
    const { data, error: err } = await supabase
      .from('employers')
      .insert({
        user_id: userId,
        name: input.name.trim(),
        default_hourly_rate: input.default_hourly_rate,
        color: input.color,
        is_archived: false,
      })
      .select()
      .single();

    if (err) throw err;
    const normalized: Employer = {
      ...data,
      default_hourly_rate:
        data.default_hourly_rate != null ? Number(data.default_hourly_rate) : null,
    };
    setEmployers((prev) =>
      [...prev, normalized].sort((a, b) => a.name.localeCompare(b.name))
    );
    return normalized;
  };

  const updateEmployer = async (
    id: string,
    input: Partial<EmployerInput>
  ): Promise<Employer> => {
    if (!userId) throw new Error('Not signed in');
    const payload: Record<string, unknown> = {};
    if (input.name !== undefined) payload.name = input.name.trim();
    if (input.default_hourly_rate !== undefined)
      payload.default_hourly_rate = input.default_hourly_rate;
    if (input.color !== undefined) payload.color = input.color;
    if (input.is_archived !== undefined) payload.is_archived = input.is_archived;

    const { data, error: err } = await supabase
      .from('employers')
      .update(payload)
      .eq('id', id)
      .eq('user_id', userId)
      .select()
      .single();

    if (err) throw err;
    const normalized: Employer = {
      ...data,
      default_hourly_rate:
        data.default_hourly_rate != null ? Number(data.default_hourly_rate) : null,
    };
    setEmployers((prev) => prev.map((e) => (e.id === id ? normalized : e)));
    return normalized;
  };

  // --- Settings ---
  const updateSettings = async (
    patch: Partial<
      Pick<
        UserSettings,
        | 'reminder_enabled'
        | 'reminder_time'
        | 'allow_future_dates'
        | 'fortnight_anchor_date'
      >
    >
  ): Promise<UserSettings> => {
    if (!userId) throw new Error('Not signed in');
    const { data, error: err } = await supabase
      .from('user_settings')
      .upsert(
        {
          user_id: userId,
          timezone: 'Australia/Melbourne',
          ...patch,
        },
        { onConflict: 'user_id' }
      )
      .select()
      .single();
    if (err) throw err;
    setSettings(data);
    return data;
  };

  return {
    employers,
    activeEmployers,
    employersMap,
    transactions,
    settings,
    loading,
    error,
    refresh: fetchAll,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    addEmployer,
    updateEmployer,
    updateSettings,
  };
}
