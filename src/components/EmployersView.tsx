import React, { useMemo, useState } from 'react';
import { Archive, ArchiveRestore, Building2, Check, Loader2, Pencil, Plus, X } from 'lucide-react';
import type { Employer, EmployerInput, Transaction } from '../types/database';
import { formatAUD } from '../lib/currency';

interface EmployersViewProps {
  employers: Employer[];
  transactions: Transaction[];
  onAddEmployer: (input: EmployerInput) => Promise<Employer>;
  onUpdateEmployer: (id: string, input: Partial<EmployerInput>) => Promise<Employer>;
}

const COLOR_SWATCHES = [
  '#10b981',
  '#3b82f6',
  '#f59e0b',
  '#ec4899',
  '#8b5cf6',
  '#06b6d4',
  '#ef4444',
  '#84cc16',
];

export function EmployersView({
  employers,
  transactions,
  onAddEmployer,
  onUpdateEmployer,
}: EmployersViewProps) {
  const [name, setName] = useState('');
  const [rate, setRate] = useState('');
  const [color, setColor] = useState(COLOR_SWATCHES[0]);
  const [showArchived, setShowArchived] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editRate, setEditRate] = useState('');
  const [editColor, setEditColor] = useState(COLOR_SWATCHES[0]);

  const statsByEmployer = useMemo(() => {
    const map = new Map<string, { total: number; shifts: number }>();
    for (const tx of transactions) {
      if (!tx.employer_id) continue;
      const cur = map.get(tx.employer_id) ?? { total: 0, shifts: 0 };
      cur.total += tx.amount;
      cur.shifts += 1;
      map.set(tx.employer_id, cur);
    }
    return map;
  }, [transactions]);

  const visibleEmployers = useMemo(
    () => employers.filter((e) => (showArchived ? true : !e.is_archived)),
    [employers, showArchived]
  );

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError('Employer name is required.');
      return;
    }
    const parsedRate = rate.trim() ? parseFloat(rate) : null;
    if (parsedRate !== null && (!Number.isFinite(parsedRate) || parsedRate < 0)) {
      setError('Hourly rate must be 0 or greater.');
      return;
    }

    setSaving(true);
    try {
      await onAddEmployer({
        name: name.trim(),
        default_hourly_rate: parsedRate,
        color,
      });
      setName('');
      setRate('');
      setColor(COLOR_SWATCHES[(employers.length + 1) % COLOR_SWATCHES.length]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add employer.');
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (emp: Employer) => {
    setEditingId(emp.id);
    setEditName(emp.name);
    setEditRate(emp.default_hourly_rate != null ? String(emp.default_hourly_rate) : '');
    setEditColor(emp.color);
  };

  const handleSaveEdit = async (id: string) => {
    if (!editName.trim()) return;
    const parsedRate = editRate.trim() ? parseFloat(editRate) : null;
    if (parsedRate !== null && (!Number.isFinite(parsedRate) || parsedRate < 0)) return;

    setSaving(true);
    try {
      await onUpdateEmployer(id, {
        name: editName.trim(),
        default_hourly_rate: parsedRate,
        color: editColor,
      });
      setEditingId(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5 max-w-3xl mx-auto">
      {/* Add Employer Form */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5">
        <h2 className="text-base font-bold mb-3 flex items-center gap-2">
          <Building2 className="h-5 w-5 text-emerald-500" />
          Add Employer
        </h2>

        <form onSubmit={handleAdd} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="emp-name" className="block text-xs font-medium text-slate-500 mb-1">
                Employer Name *
              </label>
              <input
                id="emp-name"
                type="text"
                required
                placeholder="e.g. Brunswick Cafe, Coles, Tutoring"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 text-sm"
              />
            </div>

            <div>
              <label htmlFor="emp-rate" className="block text-xs font-medium text-slate-500 mb-1">
                Default Hourly Rate (AUD, optional)
              </label>
              <input
                id="emp-rate"
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                placeholder="e.g. 32.50"
                value={rate}
                onChange={(e) => setRate(e.target.value)}
                className="w-full min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-slate-500">Badge color:</span>
              {COLOR_SWATCHES.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  aria-label={`Select color ${swatch}`}
                  onClick={() => setColor(swatch)}
                  className={`h-7 w-7 rounded-full transition ${
                    color === swatch ? 'ring-2 ring-offset-2 ring-emerald-500 dark:ring-offset-slate-900' : ''
                  }`}
                  style={{ backgroundColor: swatch }}
                />
              ))}
            </div>

            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm inline-flex items-center gap-1.5 transition disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              Add Employer
            </button>
          </div>

          {error && <p className="text-sm text-rose-500">{error}</p>}
        </form>
      </section>

      {/* Employers List */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-bold">
            Your Employers ({visibleEmployers.length})
          </h3>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-500 cursor-pointer">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
              className="rounded border-slate-400 text-emerald-600"
            />
            Show archived
          </label>
        </div>

        {visibleEmployers.length === 0 ? (
          <p className="text-sm text-slate-500 text-center py-6">
            No employers yet. Add your first casual job above.
          </p>
        ) : (
          <div className="space-y-2.5">
            {visibleEmployers.map((emp) => {
              const stats = statsByEmployer.get(emp.id) ?? { total: 0, shifts: 0 };
              const isEditing = editingId === emp.id;

              return (
                <div
                  key={emp.id}
                  className={`rounded-xl border p-3.5 ${
                    emp.is_archived
                      ? 'border-slate-200/60 dark:border-slate-800/60 opacity-60'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60'
                  }`}
                >
                  {isEditing ? (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          className="min-h-[42px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm"
                        />
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          placeholder="Default $/hr"
                          value={editRate}
                          onChange={(e) => setEditRate(e.target.value)}
                          className="min-h-[42px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm"
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          {COLOR_SWATCHES.map((swatch) => (
                            <button
                              key={swatch}
                              type="button"
                              onClick={() => setEditColor(swatch)}
                              className={`h-6 w-6 rounded-full ${
                                editColor === swatch ? 'ring-2 ring-emerald-500' : ''
                              }`}
                              style={{ backgroundColor: swatch }}
                            />
                          ))}
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1"
                          >
                            <X className="h-3.5 w-3.5" /> Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveEdit(emp.id)}
                            className="min-h-[38px] px-3 rounded-lg bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1"
                          >
                            <Check className="h-3.5 w-3.5" /> Save
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2.5">
                          <span
                            className="h-3.5 w-3.5 rounded-full shrink-0"
                            style={{ backgroundColor: emp.color }}
                          />
                          <span className="font-semibold truncate">{emp.name}</span>
                          {emp.is_archived && (
                            <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-800">
                              Archived
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex flex-wrap gap-x-3">
                          <span>
                            {emp.default_hourly_rate != null
                              ? `Default: $${emp.default_hourly_rate.toFixed(2)}/hr`
                              : 'No default rate'}
                          </span>
                          <span>
                            {stats.shifts} shifts • {formatAUD(stats.total)} earned
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEdit(emp)}
                          aria-label={`Edit ${emp.name}`}
                          className="h-9 w-9 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateEmployer(emp.id, { is_archived: !emp.is_archived })
                          }
                          aria-label={
                            emp.is_archived ? `Unarchive ${emp.name}` : `Archive ${emp.name}`
                          }
                          className="h-9 w-9 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500"
                        >
                          {emp.is_archived ? (
                            <ArchiveRestore className="h-4 w-4" />
                          ) : (
                            <Archive className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
