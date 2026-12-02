import { useState } from 'react';
import {
  BarChart3,
  Building2,
  CalendarDays,
  DollarSign,
  Moon,
  Plus,
  Settings,
  Sun,
  Loader2,
} from 'lucide-react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ThemeProvider, useTheme } from './contexts/ThemeContext';
import { useIncomeData } from './hooks/useIncomeData';
import { AuthScreen } from './components/AuthScreen';
import { DashboardView } from './components/DashboardView';
import { CalendarView } from './components/CalendarView';
import { EmployersView } from './components/EmployersView';
import { SettingsView } from './components/SettingsView';
import { IncomeModal } from './components/IncomeModal';
import { getMelbourneTodayISO } from './lib/dateMelbourne';
import type { Transaction, TransactionInput } from './types/database';

type Tab = 'dashboard' | 'calendar' | 'employers' | 'settings';

function AppShell() {
  const { user, loading: authLoading } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const {
    employers,
    employersMap,
    transactions,
    settings,
    loading: dataLoading,
    error,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    addEmployer,
    updateEmployer,
    updateSettings,
  } = useIncomeData(user?.id);

  const [tab, setTab] = useState<Tab>('dashboard');
  const [modalOpen, setModalOpen] = useState(false);
  const [modalDate, setModalDate] = useState(() => getMelbourneTodayISO());
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <Loader2 className="h-8 w-8 animate-spin text-emerald-500" />
      </div>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  const openNewIncomeModal = (dateISO?: string) => {
    setEditingTx(null);
    setModalDate(dateISO || getMelbourneTodayISO());
    setModalOpen(true);
  };

  const openEditModal = (tx: Transaction) => {
    setEditingTx(tx);
    setModalDate(tx.transaction_date);
    setModalOpen(true);
  };

  const handleSaveTransaction = async (input: TransactionInput, editingId?: string) => {
    if (editingId) {
      await updateTransaction(editingId, input);
    } else {
      await addTransaction(input);
    }
  };

  const navItems: { id: Tab; label: string; icon: typeof BarChart3 }[] = [
    { id: 'dashboard', label: 'Summary', icon: BarChart3 },
    { id: 'calendar', label: 'Calendar', icon: CalendarDays },
    { id: 'employers', label: 'Employers', icon: Building2 },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <div className="min-h-screen pb-24 sm:pb-8 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Top Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/85 dark:bg-slate-950/85 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-500">
              <DollarSign className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-bold text-base leading-tight">ShiftLedger</h1>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Melbourne • AUD
              </p>
            </div>
          </div>

          {/* Desktop Nav */}
          <nav className="hidden sm:flex items-center gap-1" aria-label="Primary">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`min-h-[40px] px-3.5 rounded-xl text-sm font-semibold inline-flex items-center gap-2 transition ${
                    active
                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-900'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle dark mode"
              className="h-10 w-10 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-900 transition"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => openNewIncomeModal()}
              className="min-h-[42px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm inline-flex items-center gap-1.5 shadow-lg shadow-emerald-600/25 transition"
            >
              <Plus className="h-4 w-4" />
              <span>Add income</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-6xl mx-auto px-4 py-5">
        {error && (
          <div className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-sm text-rose-600 dark:text-rose-400">
            {error}
          </div>
        )}

        {dataLoading && transactions.length === 0 ? (
          <div className="py-16 flex items-center justify-center">
            <Loader2 className="h-7 w-7 animate-spin text-emerald-500" />
          </div>
        ) : (
          <>
            {tab === 'dashboard' && (
              <DashboardView
                transactions={transactions}
                employers={employers}
                employersMap={employersMap}
                settings={settings}
                onEditTransaction={openEditModal}
                onDeleteTransaction={deleteTransaction}
              />
            )}

            {tab === 'calendar' && (
              <CalendarView
                transactions={transactions}
                employersMap={employersMap}
                onAddForDate={(d) => openNewIncomeModal(d)}
                onEditTransaction={openEditModal}
                onDeleteTransaction={deleteTransaction}
              />
            )}

            {tab === 'employers' && (
              <EmployersView
                employers={employers}
                transactions={transactions}
                onAddEmployer={addEmployer}
                onUpdateEmployer={updateEmployer}
              />
            )}

            {tab === 'settings' && (
              <SettingsView settings={settings} onUpdateSettings={updateSettings} />
            )}
          </>
        )}
      </main>

      {/* Mobile Floating + Add Income CTA */}
      <button
        type="button"
        onClick={() => openNewIncomeModal()}
        className="sm:hidden fixed right-4 bottom-20 z-30 h-14 px-5 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm inline-flex items-center gap-2 shadow-xl shadow-emerald-600/35 active:scale-95 transition"
      >
        <Plus className="h-5 w-5" />
        Add income
      </button>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="sm:hidden fixed bottom-0 inset-x-0 z-30 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md grid grid-cols-4 h-16"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition ${
                active ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Log / Edit Income Modal */}
      <IncomeModal
        isOpen={modalOpen}
        initialDate={modalDate}
        editingTransaction={editingTx}
        employers={employers}
        allowFutureDatesDefault={settings?.allow_future_dates ?? false}
        onClose={() => setModalOpen(false)}
        onSave={handleSaveTransaction}
        onDelete={deleteTransaction}
        onCreateEmployer={addEmployer}
      />
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <AppShell />
      </AuthProvider>
    </ThemeProvider>
  );
}
