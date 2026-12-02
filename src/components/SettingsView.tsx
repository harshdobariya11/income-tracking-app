import { useEffect, useState } from 'react';
import { Bell, BellOff, LogOut, Moon, Sun, Smartphone, Loader2, CheckCircle2 } from 'lucide-react';
import type { UserSettings } from '../types/database';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import {
  isIOSDevice,
  isPushSupported,
  isStandalonePWA,
  subscribeToPushNotifications,
  unsubscribeFromPushNotifications,
} from '../lib/pushNotifications';

interface SettingsViewProps {
  settings: UserSettings | null;
  onUpdateSettings: (
    patch: Partial<
      Pick<
        UserSettings,
        | 'reminder_enabled'
        | 'reminder_time'
        | 'allow_future_dates'
        | 'fortnight_anchor_date'
      >
    >
  ) => Promise<UserSettings>;
}

export function SettingsView({ settings, onUpdateSettings }: SettingsViewProps) {
  const { user, signOut } = useAuth();
  const { theme, toggleTheme } = useTheme();

  const [reminderEnabled, setReminderEnabled] = useState(settings?.reminder_enabled ?? false);
  const [reminderTime, setReminderTime] = useState(
    settings?.reminder_time?.slice(0, 5) ?? '20:00'
  );
  const [fortnightAnchor, setFortnightAnchor] = useState(
    settings?.fortnight_anchor_date ?? '2026-06-29'
  );
  const [allowFutureDates, setAllowFutureDates] = useState(
    settings?.allow_future_dates ?? false
  );

  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pushLoading, setPushLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!settings) return;
    setReminderEnabled(settings.reminder_enabled);
    setReminderTime(settings.reminder_time.slice(0, 5));
    setFortnightAnchor(settings.fortnight_anchor_date);
    setAllowFutureDates(settings.allow_future_dates);
  }, [settings]);

  useEffect(() => {
    if (!isPushSupported()) return;
    navigator.serviceWorker.ready
      .then((reg) => reg.pushManager.getSubscription())
      .then((sub) => setPushSubscribed(Boolean(sub)))
      .catch(() => setPushSubscribed(false));
  }, []);

  const handleSavePreferences = async () => {
    setSaving(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      await onUpdateSettings({
        reminder_enabled: reminderEnabled,
        reminder_time: `${reminderTime}:00`,
        fortnight_anchor_date: fortnightAnchor,
        allow_future_dates: allowFutureDates,
      });
      setStatusMsg('Settings saved!');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePushDevice = async () => {
    if (!user) return;
    setPushLoading(true);
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      if (pushSubscribed) {
        await unsubscribeFromPushNotifications();
        setPushSubscribed(false);
        setStatusMsg('Push notifications disabled on this device.');
      } else {
        await subscribeToPushNotifications(user.id);
        setPushSubscribed(true);
        if (!reminderEnabled) {
          setReminderEnabled(true);
          await onUpdateSettings({
            reminder_enabled: true,
            reminder_time: `${reminderTime}:00`,
          });
        }
        setStatusMsg('This device is subscribed for daily reminders!');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not update push subscription.');
    } finally {
      setPushLoading(false);
    }
  };

  const iosNotStandalone = isIOSDevice() && !isStandalonePWA();

  return (
    <div className="space-y-5 max-w-2xl mx-auto">
      {/* Daily Reminder Notification */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold flex items-center gap-2">
              <Bell className="h-5 w-5 text-emerald-500" />
              Daily Reminder (Australia/Melbourne)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Sends a push notification at your chosen time — skipped automatically if you already
              logged income today.
            </p>
          </div>

          <label className="inline-flex items-center cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={reminderEnabled}
              onChange={(e) => setReminderEnabled(e.target.checked)}
              className="sr-only peer"
            />
            <div className="w-12 h-7 bg-slate-300 dark:bg-slate-700 rounded-full peer peer-checked:bg-emerald-600 relative transition after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:h-6 after:w-6 after:rounded-full after:bg-white after:transition peer-checked:after:translate-x-5" />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
          <div>
            <label htmlFor="reminder-time" className="block text-xs font-medium text-slate-500 mb-1">
              Reminder time (Melbourne)
            </label>
            <input
              id="reminder-time"
              type="time"
              value={reminderTime}
              onChange={(e) => setReminderTime(e.target.value)}
              className="w-full min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 text-base"
            />
          </div>

          <button
            type="button"
            onClick={handleTogglePushDevice}
            disabled={pushLoading || !isPushSupported() || iosNotStandalone}
            className={`min-h-[46px] px-4 rounded-xl font-semibold text-sm inline-flex items-center justify-center gap-2 transition disabled:opacity-50 ${
              pushSubscribed
                ? 'border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                : 'bg-emerald-600 hover:bg-emerald-500 text-white'
            }`}
          >
            {pushLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : pushSubscribed ? (
              <BellOff className="h-4 w-4" />
            ) : (
              <Bell className="h-4 w-4" />
            )}
            {pushSubscribed ? 'Disable on This Device' : 'Enable Push on This Device'}
          </button>
        </div>

        <div className="rounded-xl border border-sky-500/30 bg-sky-500/5 p-3 text-xs text-sky-700 dark:text-sky-300 flex gap-2.5">
          <Smartphone className="h-4 w-4 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">iPhone / iPad (iOS 16.4+) Note:</p>
            <p className="mt-0.5 opacity-90">
              Apple requires you to open this site in Safari, tap <strong>Share → Add to Home Screen</strong>,
              and launch ShiftLedger from your Home Screen icon before Web Push permissions will work.
              {iosNotStandalone && ' (You are currently viewing in a mobile browser tab.)'}
            </p>
          </div>
        </div>
      </section>

      {/* App Preferences */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4">
        <h2 className="text-base font-bold">Preferences</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="fortnight-anchor" className="block text-xs font-medium text-slate-500 mb-1">
              Fortnight Pay-Cycle Start Date
            </label>
            <input
              id="fortnight-anchor"
              type="date"
              value={fortnightAnchor}
              onChange={(e) => setFortnightAnchor(e.target.value)}
              className="w-full min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 text-sm"
            />
            <p className="text-[11px] text-slate-400 mt-1">
              Set any Monday (or payday) your fortnight starts on so &ldquo;This Fortnight&rdquo; aligns.
            </p>
          </div>

          <div className="flex flex-col justify-between">
            <label className="flex items-start gap-2.5 text-sm cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={allowFutureDates}
                onChange={(e) => setAllowFutureDates(e.target.checked)}
                className="mt-1 rounded border-slate-400 text-emerald-600"
              />
              <span>
                <span className="font-medium block">Allow future dates by default</span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Useful if you log confirmed upcoming rostered shifts.
                </span>
              </span>
            </label>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={toggleTheme}
            className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium inline-flex items-center gap-2 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            {theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          </button>

          <button
            type="button"
            onClick={handleSavePreferences}
            disabled={saving}
            className="min-h-[44px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm inline-flex items-center gap-2 transition disabled:opacity-50"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Save Settings
          </button>
        </div>

        {statusMsg && (
          <p className="text-sm text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4" /> {statusMsg}
          </p>
        )}
        {errorMsg && <p className="text-sm text-rose-500">{errorMsg}</p>}
      </section>

      {/* Account */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">Signed in as</p>
          <p className="font-semibold text-sm">{user?.email}</p>
        </div>
        <button
          type="button"
          onClick={signOut}
          className="min-h-[42px] px-4 rounded-xl border border-rose-500/40 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 text-sm font-semibold inline-flex items-center gap-2 transition"
        >
          <LogOut className="h-4 w-4" />
          Sign out
        </button>
      </section>
    </div>
  );
}
