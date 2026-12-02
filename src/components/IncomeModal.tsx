import React, { useEffect, useMemo, useState } from 'react';
import { X, Plus, Trash2, Loader2, Calculator } from 'lucide-react';
import type { Employer, EmployerInput, Transaction, TransactionInput } from '../types/database';
import {
  calculateHoursFromShift,
  formatDDMMYYYY,
  getMelbourneTodayISO,
} from '../lib/dateMelbourne';

interface IncomeModalProps {
  isOpen: boolean;
  initialDate: string;
  editingTransaction: Transaction | null;
  employers: Employer[];
  allowFutureDatesDefault: boolean;
  onClose: () => void;
  onSave: (input: TransactionInput, editingId?: string) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
  onCreateEmployer: (input: EmployerInput) => Promise<Employer>;
}

const QUICK_COLORS = ['#10b981', '#3b82f6', '#f59e0b', '#ec4899', '#8b5cf6', '#06b6d4'];

export function IncomeModal({
  isOpen,
  initialDate,
  editingTransaction,
  employers,
  allowFutureDatesDefault,
  onClose,
  onSave,
  onDelete,
  onCreateEmployer,
}: IncomeModalProps) {
  const melbourneToday = getMelbourneTodayISO();
  const activeEmployers = useMemo(
    () => employers.filter((e) => !e.is_archived),
    [employers]
  );

  const [date, setDate] = useState(initialDate || melbourneToday);
  const [employerId, setEmployerId] = useState<string>('');
  const [amount, setAmount] = useState<string>('');
  const [amountManuallyEdited, setAmountManuallyEdited] = useState(false);
  const [hours, setHours] = useState<string>('');
  const [shiftStart, setShiftStart] = useState<string>('');
  const [shiftEnd, setShiftEnd] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [allowFuture, setAllowFuture] = useState(allowFutureDatesDefault);

  // Inline quick-add employer state
  const [showNewEmployer, setShowNewEmployer] = useState(false);
  const [newEmpName, setNewEmpName] = useState('');
  const [newEmpRate, setNewEmpRate] = useState('');
  const [creatingEmployer, setCreatingEmployer] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setConfirmDelete(false);
    setShowNewEmployer(false);
    setAllowFuture(allowFutureDatesDefault);

    if (editingTransaction) {
      setDate(editingTransaction.transaction_date);
      setEmployerId(editingTransaction.employer_id ?? '');
      setAmount(editingTransaction.amount.toFixed(2));
      setAmountManuallyEdited(true);
      setHours(
        editingTransaction.hours_worked != null
          ? String(editingTransaction.hours_worked)
          : ''
      );
      setShiftStart(editingTransaction.shift_start?.slice(0, 5) ?? '');
      setShiftEnd(editingTransaction.shift_end?.slice(0, 5) ?? '');
      setNotes(editingTransaction.notes ?? '');
    } else {
      setDate(initialDate || melbourneToday);
      setEmployerId(activeEmployers[0]?.id ?? '');
      setAmount('');
      setAmountManuallyEdited(false);
      setHours('');
      setShiftStart('');
      setShiftEnd('');
      setNotes('');
    }
  }, [isOpen, editingTransaction, initialDate, melbourneToday, allowFutureDatesDefault, activeEmployers]);

  const selectedEmployer = useMemo(
    () => employers.find((e) => e.id === employerId) ?? null,
    [employers, employerId]
  );

  // Auto-calculate hours when both shift start and shift end are provided
  useEffect(() => {
    if (!shiftStart || !shiftEnd) return;
    const computed = calculateHoursFromShift(shiftStart, shiftEnd);
    if (computed !== null) {
      setHours(String(computed));
    }
  }, [shiftStart, shiftEnd]);

  // Auto-calculate AUD amount from hours * employer's default hourly rate unless overridden
  useEffect(() => {
    if (amountManuallyEdited) return;
    const rate = selectedEmployer?.default_hourly_rate;
    const hrs = parseFloat(hours);
    if (rate != null && rate > 0 && Number.isFinite(hrs) && hrs > 0) {
      setAmount((hrs * rate).toFixed(2));
    }
  }, [hours, selectedEmployer, amountManuallyEdited]);

  if (!isOpen) return null;

  const handleQuickCreateEmployer = async () => {
    if (!newEmpName.trim()) {
      setError('Enter an employer name.');
      return;
    }
    const parsedRate = newEmpRate.trim() ? parseFloat(newEmpRate) : null;
    if (parsedRate !== null && (Number.isNaN(parsedRate) || parsedRate < 0)) {
      setError('Hourly rate must be 0 or greater.');
      return;
    }

    setCreatingEmployer(true);
    setError(null);
    try {
      const created = await onCreateEmployer({
        name: newEmpName.trim(),
        default_hourly_rate: parsedRate,
        color: QUICK_COLORS[employers.length % QUICK_COLORS.length],
      });
      setEmployerId(created.id);
      setNewEmpName('');
      setNewEmpRate('');
      setShowNewEmployer(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add employer.');
    } finally {
      setCreatingEmployer(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!date) {
      setError('Please pick a date.');
      return;
    }
    if (!allowFuture && date > melbourneToday) {
      setError(
        `Future dates are blocked (Melbourne today is ${formatDDMMYYYY(
          melbourneToday
        )}). Tick "Allow future date" below if logging an upcoming confirmed shift.`
      );
      return;
    }

    const parsedAmount = parseFloat(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount < 0) {
      setError('Please enter a valid non-negative AUD amount.');
      return;
    }

    let parsedHours: number | null = null;
    if (hours.trim() !== '') {
      parsedHours = parseFloat(hours);
      if (!Number.isFinite(parsedHours) || parsedHours < 0) {
        setError('Hours worked must be 0 or greater.');
        return;
      }
    }

    setSubmitting(true);
    try {
      await onSave(
        {
          type: 'income',
          transaction_date: date,
          employer_id: employerId || null,
          amount: Math.round(parsedAmount * 100) / 100,
          hours_worked: parsedHours,
          shift_start: shiftStart || null,
          shift_end: shiftEnd || null,
          notes: notes.trim() || null,
        },
        editingTransaction?.id
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save entry.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!editingTransaction || !onDelete) return;
    setSubmitting(true);
    try {
      await onDelete(editingTransaction.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete entry.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="income-modal-title"
    >
      <div className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-5 sm:p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 id="income-modal-title" className="text-lg font-bold">
            {editingTransaction ? 'Edit Income Entry' : 'Log Income'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="h-10 w-10 rounded-full flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Date */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="tx-date" className="text-sm font-medium">
                Date ({formatDDMMYYYY(date)})
              </label>
              <button
                type="button"
                onClick={() => setDate(melbourneToday)}
                className="text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline"
              >
                Today ({formatDDMMYYYY(melbourneToday)})
              </button>
            </div>
            <input
              id="tx-date"
              type="date"
              required
              max={allowFuture ? undefined : melbourneToday}
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full min-h-[48px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 text-base focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            <label className="mt-1.5 inline-flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 cursor-pointer">
              <input
                type="checkbox"
                checked={allowFuture}
                onChange={(e) => setAllowFuture(e.target.checked)}
                className="rounded border-slate-400 text-emerald-600 focus:ring-emerald-500"
              />
              Allow future date
            </label>
          </div>

          {/* Employer quick selector */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="tx-employer" className="text-sm font-medium">
                Employer
              </label>
              <button
                type="button"
                onClick={() => setShowNewEmployer((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
              >
                <Plus className="h-3.5 w-3.5" />
                {showNewEmployer ? 'Cancel new employer' : 'New employer'}
              </button>
            </div>

            {activeEmployers.length > 0 && (
              <div className="flex flex-wrap gap-2 mb-2">
                {activeEmployers.map((emp) => {
                  const selected = emp.id === employerId;
                  return (
                    <button
                      key={emp.id}
                      type="button"
                      onClick={() => {
                        setEmployerId(emp.id);
                        setAmountManuallyEdited(false);
                      }}
                      className={`min-h-[40px] px-3 py-1.5 rounded-xl text-sm font-medium border flex items-center gap-2 transition ${
                        selected
                          ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: emp.color }}
                      />
                      <span>{emp.name}</span>
                      {emp.default_hourly_rate != null && (
                        <span className="text-xs opacity-70">
                          ${emp.default_hourly_rate}/hr
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            <select
              id="tx-employer"
              value={employerId}
              onChange={(e) => {
                setEmployerId(e.target.value);
                setAmountManuallyEdited(false);
              }}
              className="w-full min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 text-base focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="">No employer selected</option>
              {employers.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.name}
                  {emp.is_archived ? ' (Archived)' : ''}
                  {emp.default_hourly_rate != null ? ` — $${emp.default_hourly_rate}/hr` : ''}
                </option>
              ))}
            </select>

            {showNewEmployer && (
              <div className="mt-2.5 p-3 rounded-xl border border-emerald-500/30 bg-emerald-500/5 space-y-2.5">
                <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  Quick-add employer
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    placeholder="Employer name (e.g. Woolworths)"
                    value={newEmpName}
                    onChange={(e) => setNewEmpName(e.target.value)}
                    className="min-h-[42px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
                  />
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    inputMode="decimal"
                    placeholder="Default $/hr (optional)"
                    value={newEmpRate}
                    onChange={(e) => setNewEmpRate(e.target.value)}
                    className="min-h-[42px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleQuickCreateEmployer}
                  disabled={creatingEmployer}
                  className="min-h-[40px] px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold inline-flex items-center gap-1.5"
                >
                  {creatingEmployer && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Save & select employer
                </button>
              </div>
            )}
          </div>

          {/* Amount (AUD) */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="tx-amount" className="text-sm font-medium">
                Amount Earned (AUD) *
              </label>
              {selectedEmployer?.default_hourly_rate != null && hours && (
                <button
                  type="button"
                  onClick={() => setAmountManuallyEdited(false)}
                  className="inline-flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400 hover:underline"
                >
                  <Calculator className="h-3.5 w-3.5" />
                  {amountManuallyEdited
                    ? `Recalc (${hours}h × $${selectedEmployer.default_hourly_rate})`
                    : `Auto: ${hours}h × $${selectedEmployer.default_hourly_rate}/hr`}
                </button>
              )}
            </div>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-lg font-bold text-slate-400">
                $
              </span>
              <input
                id="tx-amount"
                type="number"
                required
                min="0"
                step="0.01"
                inputMode="decimal"
                placeholder="0.00"
                value={amount}
                onChange={(e) => {
                  setAmount(e.target.value);
                  setAmountManuallyEdited(true);
                }}
                className="w-full min-h-[54px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-14 text-2xl font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400">
                AUD
              </span>
            </div>
          </div>

          {/* Hours + optional shift start/end */}
          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label htmlFor="tx-hours" className="block text-xs font-medium mb-1 text-slate-500 dark:text-slate-400">
                Hours (opt.)
              </label>
              <input
                id="tx-hours"
                type="number"
                min="0"
                step="0.05"
                inputMode="decimal"
                placeholder="e.g. 5.5"
                value={hours}
                onChange={(e) => setHours(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label htmlFor="tx-start" className="block text-xs font-medium mb-1 text-slate-500 dark:text-slate-400">
                Start (opt.)
              </label>
              <input
                id="tx-start"
                type="time"
                value={shiftStart}
                onChange={(e) => setShiftStart(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label htmlFor="tx-end" className="block text-xs font-medium mb-1 text-slate-500 dark:text-slate-400">
                End (opt.)
              </label>
              <input
                id="tx-end"
                type="time"
                value={shiftEnd}
                onChange={(e) => setShiftEnd(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          {/* Notes */}
          <div>
            <label htmlFor="tx-notes" className="block text-sm font-medium mb-1.5">
              Notes (optional)
            </label>
            <input
              id="tx-notes"
              type="text"
              placeholder="Penalty rates, weekend loading, location..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          {error && (
            <p className="text-sm text-rose-600 dark:text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-xl px-3.5 py-2.5">
              {error}
            </p>
          )}

          <div className="flex items-center gap-3 pt-1">
            {editingTransaction && onDelete && (
              <>
                {confirmDelete ? (
                  <button
                    type="button"
                    onClick={handleDelete}
                    disabled={submitting}
                    className="min-h-[48px] px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-semibold text-sm transition"
                  >
                    Confirm delete
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    aria-label="Delete entry"
                    className="min-h-[48px] px-3.5 rounded-xl border border-rose-500/40 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 flex items-center justify-center transition"
                  >
                    <Trash2 className="h-5 w-5" />
                  </button>
                )}
              </>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="flex-1 min-h-[50px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-base flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/20 transition disabled:opacity-50"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {editingTransaction ? 'Save Changes' : 'Save Income'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
