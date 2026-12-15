import React, { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import toast from 'react-hot-toast';
import { Moon, Save, Sun } from 'lucide-react';
import { updateProfile } from '../redux/slices/authSlice';
import { setTheme } from '../redux/slices/uiSlice';

const Settings = () => {
  const dispatch = useDispatch();
  const { user } = useSelector((state) => state.auth);
  const { theme } = useSelector((state) => state.ui);

  const [prefs, setPrefs] = useState({
    emailNotifications: user?.notificationPreferences?.emailNotifications ?? true,
    pushNotifications: user?.notificationPreferences?.pushNotifications ?? true,
    taskAssigned: user?.notificationPreferences?.taskAssigned ?? true,
    projectUpdates: user?.notificationPreferences?.projectUpdates ?? true,
    messageAlerts: user?.notificationPreferences?.messageAlerts ?? true,
    deadlineReminders: user?.notificationPreferences?.deadlineReminders ?? true,
  });
  const [saving, setSaving] = useState(false);

  const handleThemeChange = (nextTheme) => {
    dispatch(setTheme(nextTheme));
    dispatch(updateProfile({ themePreference: nextTheme }));
  };

  const handleSavePrefs = async (e) => {
    e.preventDefault();
    setSaving(true);
    const res = await dispatch(updateProfile({ notificationPreferences: prefs }));
    setSaving(false);
    if (updateProfile.fulfilled.match(res)) {
      toast.success('Preferences saved');
    } else {
      toast.error(res.payload);
    }
  };

  const PREF_LABELS = [
    { key: 'emailNotifications', label: 'Email notifications' },
    { key: 'pushNotifications', label: 'Real-time in-app notifications' },
    { key: 'taskAssigned', label: 'Task assignments & updates' },
    { key: 'projectUpdates', label: 'Project & team invitations' },
    { key: 'messageAlerts', label: 'New direct & channel messages' },
    { key: 'deadlineReminders', label: 'Upcoming deadline reminders' },
  ];

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Customize workspace appearance and notification delivery preferences.
        </p>
      </div>

      {/* Theme */}
      <div className="ts-card p-6 space-y-4">
        <h2 className="font-semibold">Appearance</h2>
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => handleThemeChange('light')}
            className={`p-4 rounded-xl border flex items-center gap-3 transition ${
              theme === 'light'
                ? 'border-indigo-500 bg-indigo-500/10'
                : 'border-slate-200 dark:border-slate-800'
            }`}
          >
            <Sun className="w-5 h-5 text-amber-500" />
            <div className="text-left">
              <p className="text-sm font-semibold">Light Mode</p>
              <p className="text-xs text-slate-500">Clean bright workspace</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => handleThemeChange('dark')}
            className={`p-4 rounded-xl border flex items-center gap-3 transition ${
              theme === 'dark'
                ? 'border-indigo-500 bg-indigo-500/10'
                : 'border-slate-200 dark:border-slate-800'
            }`}
          >
            <Moon className="w-5 h-5 text-indigo-400" />
            <div className="text-left">
              <p className="text-sm font-semibold">Dark Mode</p>
              <p className="text-xs text-slate-500">Low-glare night theme</p>
            </div>
          </button>
        </div>
      </div>

      {/* Notification Preferences */}
      <form onSubmit={handleSavePrefs} className="ts-card p-6 space-y-4">
        <h2 className="font-semibold">Notification Preferences</h2>
        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {PREF_LABELS.map((item) => (
            <label
              key={item.key}
              className="flex items-center justify-between py-3 cursor-pointer"
            >
              <span className="text-sm">{item.label}</span>
              <input
                type="checkbox"
                checked={prefs[item.key]}
                onChange={(e) => setPrefs({ ...prefs, [item.key]: e.target.checked })}
                className="w-4 h-4 accent-indigo-600"
              />
            </label>
          ))}
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-medium"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Preferences'}
          </button>
        </div>
      </form>
    </div>
  );
};

export default Settings;
