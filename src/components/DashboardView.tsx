import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { startOfWeek } from 'date-fns';
import { Calendar, Download, Pencil, Trash2 } from 'lucide-react';
import type { Employer, Transaction, UserSettings } from '../types/database';
import {
  formatDDMMYYYY,
  formatTimeShort,
  getAustralianFYRange,
  getFortnightRange,
  getMelbourneTodayISO,
  getMonthRange,
  getWeekRange,
  parseISODate,
  toISODate,
} from '../lib/dateMelbourne';
import { formatAUD, formatAUDCompact } from '../lib/currency';
import { exportTransactionsToCSV, exportTransactionsToICS } from '../lib/exportUtils';

interface DashboardViewProps {
  transactions: Transaction[];
  employers: Employer[];
  employersMap: Map<string, Employer>;
  settings: UserSettings | null;
  onEditTransaction: (tx: Transaction) => void;
  onDeleteTransaction: (id: string) => Promise<void>;
}

export function DashboardView({
  transactions,
  employers,
  employersMap,
  settings,
  onEditTransaction,
  onDeleteTransaction,
}: DashboardViewProps) {
  const todayISO = getMelbourneTodayISO();
  const weekRange = useMemo(() => getWeekRange(todayISO), [todayISO]);
  const fortnightRange = useMemo(
    () => getFortnightRange(todayISO, settings?.fortnight_anchor_date ?? '2026-06-29'),
    [todayISO, settings?.fortnight_anchor_date]
  );
  const monthRange = useMemo(() => getMonthRange(todayISO), [todayISO]);
  const fyRange = useMemo(() => getAustralianFYRange(todayISO), [todayISO]);

  // Filter state defaults to current Australian Financial Year
  const [filterFrom, setFilterFrom] = useState(fyRange.start);
  const [filterTo, setFilterTo] = useState(fyRange.end);
  const [filterEmployerId, setFilterEmployerId] = useState<string>('all');

  // Top summary cards (always calculated across all income transactions)
  const summaries = useMemo(() => {
    let today = 0;
    let week = 0;
    let fortnight = 0;
    let month = 0;
    let fy = 0;

    for (const tx of transactions) {
      const d = tx.transaction_date;
      if (d === todayISO) today += tx.amount;
      if (d >= weekRange.start && d <= weekRange.end) week += tx.amount;
      if (d >= fortnightRange.start && d <= fortnightRange.end) fortnight += tx.amount;
      if (d >= monthRange.start && d <= monthRange.end) month += tx.amount;
      if (d >= fyRange.start && d <= fyRange.end) fy += tx.amount;
    }
    return { today, week, fortnight, month, fy };
  }, [transactions, todayISO, weekRange, fortnightRange, monthRange, fyRange]);

  const filteredTransactions = useMemo(() => {
    return transactions.filter((tx) => {
      if (filterFrom && tx.transaction_date < filterFrom) return false;
      if (filterTo && tx.transaction_date > filterTo) return false;
      if (filterEmployerId !== 'all') {
        if (filterEmployerId === 'none' && tx.employer_id !== null) return false;
        if (filterEmployerId !== 'none' && tx.employer_id !== filterEmployerId) return false;
      }
      return true;
    });
  }, [transactions, filterFrom, filterTo, filterEmployerId]);

  const filteredTotal = useMemo(
    () => filteredTransactions.reduce((sum, tx) => sum + tx.amount, 0),
    [filteredTransactions]
  );

  // Weekly Bar Chart data
  const weeklyChartData = useMemo(() => {
    const byWeek = new Map<string, number>();
    for (const tx of filteredTransactions) {
      const wkStart = toISODate(startOfWeek(parseISODate(tx.transaction_date), { weekStartsOn: 1 }));
      byWeek.set(wkStart, (byWeek.get(wkStart) ?? 0) + tx.amount);
    }
    return Array.from(byWeek.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-12)
      .map(([weekStart, total]) => ({
        weekStart,
        label: formatDDMMYYYY(weekStart).slice(0, 5), // DD/MM
        total: Math.round(total * 100) / 100,
      }));
  }, [filteredTransactions]);

  // Employer Pie Chart + Breakdown Table data
  const employerBreakdown = useMemo(() => {
    const map = new Map<
      string,
      { id: string; name: string; color: string; total: number; hours: number; shifts: number }
    >();

    for (const tx of filteredTransactions) {
      const key = tx.employer_id ?? 'none';
      const emp = tx.employer_id ? employersMap.get(tx.employer_id) : null;
      const existing = map.get(key);
      if (existing) {
        existing.total += tx.amount;
        existing.hours += tx.hours_worked ?? 0;
        existing.shifts += 1;
      } else {
        map.set(key, {
          id: key,
          name: emp?.name ?? 'No Employer',
          color: emp?.color ?? '#64748b',
          total: tx.amount,
          hours: tx.hours_worked ?? 0,
          shifts: 1,
        });
      }
    }

    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [filteredTransactions, employersMap]);

  const applyPreset = (preset: 'week' | 'month' | 'fy' | 'all') => {
    if (preset === 'week') {
      setFilterFrom(weekRange.start);
      setFilterTo(weekRange.end);
    } else if (preset === 'month') {
      setFilterFrom(monthRange.start);
      setFilterTo(monthRange.end);
    } else if (preset === 'fy') {
      setFilterFrom(fyRange.start);
      setFilterTo(fyRange.end);
    } else {
      setFilterFrom('');
      setFilterTo('');
    }
  };

  return (
    <div className="space-y-5">
      {/* KPI Cards */}
      <section aria-label="Income totals" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <SummaryCard title="Today" subtitle={formatDDMMYYYY(todayISO)} amount={summaries.today} highlight />
        <SummaryCard
          title="This Week"
          subtitle={`${formatDDMMYYYY(weekRange.start).slice(0, 5)}–${formatDDMMYYYY(weekRange.end).slice(0, 5)}`}
          amount={summaries.week}
        />
        <SummaryCard
          title="This Fortnight"
          subtitle={`${formatDDMMYYYY(fortnightRange.start).slice(0, 5)}–${formatDDMMYYYY(fortnightRange.end).slice(0, 5)}`}
          amount={summaries.fortnight}
        />
        <SummaryCard
          title="This Month"
          subtitle={`${formatDDMMYYYY(monthRange.start).slice(3)}`}
          amount={summaries.month}
        />
        <SummaryCard
          title={fyRange.label ?? 'This FY'}
          subtitle="1 Jul – 30 Jun"
          amount={summaries.fy}
          className="col-span-2 sm:col-span-1"
        />
      </section>

      {/* Filters + Export */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400 mr-1">
              Quick range:
            </span>
            <button
              type="button"
              onClick={() => applyPreset('week')}
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition"
            >
              This Week
            </button>
            <button
              type="button"
              onClick={() => applyPreset('month')}
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition"
            >
              This Month
            </button>
            <button
              type="button"
              onClick={() => applyPreset('fy')}
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition"
            >
              {fyRange.label}
            </button>
            <button
              type="button"
              onClick={() => applyPreset('all')}
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition"
            >
              All Time
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={filteredTransactions.length === 0}
              onClick={() =>
                exportTransactionsToCSV(
                  filteredTransactions,
                  employersMap,
                  `shiftledger-${filterFrom || 'all'}-to-${filterTo || 'now'}.csv`
                )
              }
              className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40 transition"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
            <button
              type="button"
              disabled={filteredTransactions.length === 0}
              onClick={() =>
                exportTransactionsToICS(
                  filteredTransactions,
                  employersMap,
                  `shiftledger-${filterFrom || 'all'}-to-${filterTo || 'now'}.ics`
                )
              }
              className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40 transition"
            >
              <Calendar className="h-3.5 w-3.5" />
              Export .ics
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="filter-from" className="block text-xs font-medium text-slate-500 mb-1">
              From
            </label>
            <input
              id="filter-from"
              type="date"
              value={filterFrom}
              onChange={(e) => setFilterFrom(e.target.value)}
              className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm"
            />
          </div>
          <div>
            <label htmlFor="filter-to" className="block text-xs font-medium text-slate-500 mb-1">
              To
            </label>
            <input
              id="filter-to"
              type="date"
              value={filterTo}
              onChange={(e) => setFilterTo(e.target.value)}
              className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm"
            />
          </div>
          <div>
            <label htmlFor="filter-emp" className="block text-xs font-medium text-slate-500 mb-1">
              Employer
            </label>
            <select
              id="filter-emp"
              value={filterEmployerId}
              onChange={(e) => setFilterEmployerId(e.target.value)}
              className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm"
            >
              <option value="all">All employers</option>
              {employers.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.name} {emp.is_archived ? '(Archived)' : ''}
                </option>
              ))}
              <option value="none">No employer</option>
            </select>
          </div>
        </div>

        <div className="text-xs text-slate-500 dark:text-slate-400">
          Showing <strong className="text-slate-800 dark:text-slate-200">{filteredTransactions.length}</strong>{' '}
          entries totaling{' '}
          <strong className="text-emerald-600 dark:text-emerald-400">{formatAUD(filteredTotal)}</strong>
        </div>
      </section>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5">
          <h3 className="text-base font-bold mb-1">Weekly Income</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Up to last 12 weeks in selected range (AUD)
          </p>
          {weeklyChartData.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-sm text-slate-400">
              No entries in this date range yet.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weeklyChartData} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                  <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#94a3b8' }} />
                  <YAxis
                    tickFormatter={(v) => `$${v}`}
                    tick={{ fontSize: 12, fill: '#94a3b8' }}
                    width={55}
                  />
                  <Tooltip
                    formatter={(val: number) => [formatAUD(val), 'Earned']}
                    labelFormatter={(lbl) => `Week of ${lbl}`}
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      borderColor: '#334155',
                      borderRadius: '0.75rem',
                      color: '#f8fafc',
                    }}
                  />
                  <Bar dataKey="total" fill="#10b981" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5">
          <h3 className="text-base font-bold mb-1">By Employer</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
            Share of filtered earnings
          </p>
          {employerBreakdown.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-sm text-slate-400">
              No employer breakdown yet.
            </div>
          ) : (
            <>
              <div className="h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={employerBreakdown}
                      dataKey="total"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={45}
                      outerRadius={78}
                      paddingAngle={2}
                    >
                      {employerBreakdown.map((entry) => (
                        <Cell key={entry.id} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val: number) => formatAUD(val)}
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        borderColor: '#334155',
                        borderRadius: '0.75rem',
                        color: '#f8fafc',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="mt-2 space-y-2 max-h-40 overflow-y-auto">
                {employerBreakdown.map((item) => {
                  const pct = filteredTotal > 0 ? Math.round((item.total / filteredTotal) * 100) : 0;
                  return (
                    <div key={item.id} className="flex items-center justify-between text-xs sm:text-sm">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="truncate font-medium">{item.name}</span>
                        <span className="text-slate-400 text-xs">({item.shifts})</span>
                      </div>
                      <div className="shrink-0 font-semibold">
                        {formatAUD(item.total)}{' '}
                        <span className="text-xs text-slate-400 font-normal">({pct}%)</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </section>
      </div>

      {/* Filtered Entries List */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5">
        <h3 className="text-base font-bold mb-3">Entries ({filteredTransactions.length})</h3>
        {filteredTransactions.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400 py-6 text-center">
            No entries match your filters. Tap "+ Add income" to log a shift.
          </p>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {filteredTransactions.slice(0, 50).map((tx) => {
              const emp = tx.employer_id ? employersMap.get(tx.employer_id) : null;
              return (
                <div
                  key={tx.id}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800">
                        {formatDDMMYYYY(tx.transaction_date)}
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: emp?.color ?? '#10b981' }}
                        />
                        {emp?.name ?? 'No Employer'}
                      </span>
                      {tx.hours_worked != null && (
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          {tx.hours_worked}h
                        </span>
                      )}
                      {tx.shift_start && tx.shift_end && (
                        <span className="text-xs text-slate-400">
                          {formatTimeShort(tx.shift_start)}–{formatTimeShort(tx.shift_end)}
                        </span>
                      )}
                    </div>
                    {tx.notes && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 truncate">
                        {tx.notes}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-bold text-emerald-600 dark:text-emerald-400">
                      {formatAUD(tx.amount)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onEditTransaction(tx)}
                      aria-label="Edit entry"
                      className="h-9 w-9 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-400 hover:text-slate-900 dark:hover:text-white"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteTransaction(tx.id)}
                      aria-label="Delete entry"
                      className="h-9 w-9 rounded-lg hover:bg-rose-500/10 flex items-center justify-center text-slate-400 hover:text-rose-500"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
            {filteredTransactions.length > 50 && (
              <p className="pt-3 text-xs text-center text-slate-400">
                Showing latest 50 entries. Export CSV to view all {filteredTransactions.length}.
              </p>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

function SummaryCard({
  title,
  subtitle,
  amount,
  highlight = false,
  className = '',
}: {
  title: string;
  subtitle: string;
  amount: number;
  highlight?: boolean;
  className?: string;
}) {
  return (
    <div
      className={`rounded-2xl border p-4 ${
        highlight
          ? 'border-emerald-500/40 bg-emerald-500/10'
          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
      } ${className}`}
    >
      <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">{title}</p>
      <p className="text-xl sm:text-2xl font-extrabold mt-1 tracking-tight">
        {formatAUDCompact(amount)}
      </p>
      <p className="text-[11px] text-slate-400 mt-0.5">{subtitle}</p>
    </div>
  );
}
