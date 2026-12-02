import { useMemo, useState } from 'react';
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  startOfMonth,
  startOfWeek,
  subMonths,
} from 'date-fns';
import { ChevronLeft, ChevronRight, Plus, Pencil, Trash2, AlertCircle } from 'lucide-react';
import type { Employer, Transaction } from '../types/database';
import {
  formatDDMMYYYY,
  formatFriendlyAU,
  formatTimeShort,
  getMelbourneTodayISO,
  parseISODate,
  toISODate,
} from '../lib/dateMelbourne';
import { formatAUD, formatAUDCompact } from '../lib/currency';

interface CalendarViewProps {
  transactions: Transaction[];
  employersMap: Map<string, Employer>;
  onAddForDate: (isoDate: string) => void;
  onEditTransaction: (tx: Transaction) => void;
  onDeleteTransaction: (id: string) => Promise<void>;
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function CalendarView({
  transactions,
  employersMap,
  onAddForDate,
  onEditTransaction,
  onDeleteTransaction,
}: CalendarViewProps) {
  const todayISO = getMelbourneTodayISO();
  const [currentMonth, setCurrentMonth] = useState(() => startOfMonth(parseISODate(todayISO)));
  const [selectedDateISO, setSelectedDateISO] = useState(todayISO);

  // Group transactions by YYYY-MM-DD
  const byDate = useMemo(() => {
    const map = new Map<string, { total: number; items: Transaction[] }>();
    for (const tx of transactions) {
      const existing = map.get(tx.transaction_date);
      if (existing) {
        existing.total += tx.amount;
        existing.items.push(tx);
      } else {
        map.set(tx.transaction_date, { total: tx.amount, items: [tx] });
      }
    }
    return map;
  }, [transactions]);

  const calendarDays = useMemo(() => {
    const monthStart = startOfMonth(currentMonth);
    const monthEnd = endOfMonth(currentMonth);
    const gridStart = startOfWeek(monthStart, { weekStartsOn: 1 });
    const gridEnd = endOfWeek(monthEnd, { weekStartsOn: 1 });
    return eachDayOfInterval({ start: gridStart, end: gridEnd });
  }, [currentMonth]);

  const monthStats = useMemo(() => {
    const prefix = format(currentMonth, 'yyyy-MM');
    let total = 0;
    let shifts = 0;
    const daysLogged = new Set<string>();
    for (const tx of transactions) {
      if (tx.transaction_date.startsWith(prefix)) {
        total += tx.amount;
        shifts += 1;
        daysLogged.add(tx.transaction_date);
      }
    }
    return { total, shifts, daysLoggedCount: daysLogged.size };
  }, [transactions, currentMonth]);

  const selectedDayData = byDate.get(selectedDateISO) ?? { total: 0, items: [] };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Left/Main: Monthly Grid */}
      <section className="lg:col-span-7 xl:col-span-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-lg sm:text-xl font-bold">{format(currentMonth, 'MMMM yyyy')}</h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              {formatAUD(monthStats.total)} across {monthStats.shifts}{' '}
              {monthStats.shifts === 1 ? 'shift' : 'shifts'} ({monthStats.daysLoggedCount} days)
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setCurrentMonth(startOfMonth(parseISODate(todayISO)));
                setSelectedDateISO(todayISO);
              }}
              className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              Today
            </button>
            <button
              type="button"
              aria-label="Previous month"
              onClick={() => setCurrentMonth((m) => subMonths(m, 1))}
              className="h-10 w-10 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              aria-label="Next month"
              onClick={() => setCurrentMonth((m) => addMonths(m, 1))}
              className="h-10 w-10 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 dark:text-slate-400 mb-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
            Logged
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm border border-dashed border-amber-500/80 bg-amber-500/10" />
            No entry (past/today)
          </span>
        </div>

        {/* Weekday Headers */}
        <div className="grid grid-cols-7 gap-1.5 mb-1.5">
          {WEEKDAYS.map((day) => (
            <div
              key={day}
              className="text-center text-xs font-semibold text-slate-400 py-1"
            >
              {day}
            </div>
          ))}
        </div>

        {/* Days Grid */}
        <div className="grid grid-cols-7 gap-1.5">
          {calendarDays.map((day) => {
            const iso = toISODate(day);
            const inMonth = isSameMonth(day, currentMonth);
            const isToday = iso === todayISO;
            const isSelected = iso === selectedDateISO;
            const isPastOrToday = iso <= todayISO;
            const dayData = byDate.get(iso);
            const hasEntries = Boolean(dayData && dayData.items.length > 0);
            const isMissing = inMonth && isPastOrToday && !hasEntries;

            return (
              <button
                key={iso}
                type="button"
                onClick={() => setSelectedDateISO(iso)}
                aria-label={`${formatDDMMYYYY(iso)}, ${
                  hasEntries ? formatAUD(dayData!.total) : 'no entries'
                }`}
                className={`relative min-h-[64px] sm:min-h-[78px] rounded-xl p-1.5 sm:p-2 flex flex-col items-start justify-between text-left transition border ${
                  !inMonth ? 'opacity-35' : ''
                } ${
                  isSelected
                    ? 'ring-2 ring-emerald-500 border-emerald-500 bg-emerald-500/10'
                    : hasEntries
                    ? 'border-emerald-500/30 bg-emerald-500/5 hover:bg-emerald-500/10'
                    : isMissing
                    ? 'border-dashed border-amber-500/45 bg-amber-500/[0.04] hover:bg-amber-500/10'
                    : 'border-slate-200/70 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                }`}
              >
                <div className="w-full flex items-center justify-between">
                  <span
                    className={`text-xs sm:text-sm font-semibold ${
                      isToday
                        ? 'px-1.5 py-0.5 rounded-md bg-emerald-600 text-white'
                        : 'text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {format(day, 'd')}
                  </span>

                  {hasEntries && (
                    <span className="flex items-center gap-0.5">
                      {dayData!.items.slice(0, 3).map((tx) => {
                        const color =
                          (tx.employer_id && employersMap.get(tx.employer_id)?.color) ||
                          '#10b981';
                        return (
                          <span
                            key={tx.id}
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: color }}
                          />
                        );
                      })}
                    </span>
                  )}
                </div>

                {hasEntries ? (
                  <div className="w-full mt-1">
                    <div className="text-[11px] sm:text-xs font-bold text-emerald-700 dark:text-emerald-300 truncate">
                      {formatAUDCompact(dayData!.total)}
                    </div>
                    {dayData!.items.length > 1 && (
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                        {dayData!.items.length} shifts
                      </div>
                    )}
                  </div>
                ) : (
                  isMissing && (
                    <span className="text-[10px] font-medium text-amber-600/80 dark:text-amber-400/75">
                      Empty
                    </span>
                  )
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Right/Bottom: Selected Day Details */}
      <section className="lg:col-span-5 xl:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 flex flex-col">
        <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              {formatDDMMYYYY(selectedDateISO)}
              {selectedDateISO === todayISO ? ' • Today' : ''}
            </p>
            <h3 className="text-lg font-bold mt-0.5">{formatFriendlyAU(selectedDateISO)}</h3>
            <p className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">
              {formatAUD(selectedDayData.total)}
            </p>
          </div>

          <button
            type="button"
            onClick={() => onAddForDate(selectedDateISO)}
            className="min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm inline-flex items-center gap-1.5 shadow-md shadow-emerald-600/20 transition shrink-0"
          >
            <Plus className="h-4 w-4" />
            Add
          </button>
        </div>

        <div className="mt-4 flex-1 space-y-2.5">
          {selectedDayData.items.length === 0 ? (
            <div className="rounded-xl border border-dashed border-amber-500/40 bg-amber-500/5 p-5 text-center">
              <AlertCircle className="h-6 w-6 text-amber-500 mx-auto mb-2" />
              <p className="text-sm font-medium">No income logged for this day</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Tap Add to log a shift (you can add multiple employers per day).
              </p>
            </div>
          ) : (
            selectedDayData.items.map((tx) => {
              const employer = tx.employer_id ? employersMap.get(tx.employer_id) : null;
              return (
                <div
                  key={tx.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3.5 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: employer?.color ?? '#10b981' }}
                      />
                      <span className="font-semibold text-sm truncate">
                        {employer?.name ?? 'No Employer'}
                      </span>
                    </div>
                    <div className="text-base font-bold text-emerald-600 dark:text-emerald-400 mt-1">
                      {formatAUD(tx.amount)}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 space-x-2">
                      {tx.hours_worked != null && <span>{tx.hours_worked} hrs</span>}
                      {tx.shift_start && tx.shift_end && (
                        <span>
                          {formatTimeShort(tx.shift_start)} – {formatTimeShort(tx.shift_end)}
                        </span>
                      )}
                    </div>
                    {tx.notes && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 break-words">
                        {tx.notes}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onEditTransaction(tx)}
                      aria-label="Edit entry"
                      className="h-9 w-9 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white transition"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteTransaction(tx.id)}
                      aria-label="Delete entry"
                      className="h-9 w-9 rounded-lg hover:bg-rose-500/10 flex items-center justify-center text-slate-500 hover:text-rose-500 transition"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
