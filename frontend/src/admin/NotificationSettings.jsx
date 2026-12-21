
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bell,
  Mail,
  Smartphone,
  Pill,
  Clock,
  AlarmClock,
  Activity,
  HeartHandshake,
  Package,
  RefreshCw,
  CalendarClock,
  Save,
  RotateCcw,
  AlertCircle,
  CheckCircle2,
  LoaderCircle,
  ShieldCheck,
} from "lucide-react";

import api from "../api/client";
import ModuleHeader from "../components/ModuleHeader";
import "./NotificationSettings.css";

const DEFAULT_SETTINGS = {
  email_enabled: true,
  push_enabled: true,
  medicine_reminders_enabled: true,
  missed_dose_enabled: true,
  snoozed_reminders_enabled: true,
  dose_status_updates_enabled: true,
  caregiver_alerts_enabled: true,
  low_stock_alerts_enabled: true,
  refill_reminders_enabled: true,
  schedule_updates_enabled: true,
};

const CHANNELS = [
  {
    key: "email_enabled",
    title: "Email Notifications",
    description: "Allow PillSync to send notification emails to users.",
    icon: Mail,
  },
  {
    key: "push_enabled",
    title: "Push Notifications",
    description: "Allow browser and registered-device push notifications.",
    icon: Smartphone,
  },
];

const CATEGORIES = [
  {
    key: "medicine_reminders_enabled",
    title: "Medicine Reminders",
    description: "Scheduled reminders for medicines that are due.",
    icon: Pill,
  },
  {
    key: "missed_dose_enabled",
    title: "Missed Dose Alerts",
    description: "Alerts generated when a scheduled dose is missed.",
    icon: Clock,
  },
  {
    key: "snoozed_reminders_enabled",
    title: "Snoozed Reminders",
    description: "Notifications for reminders that have been snoozed.",
    icon: AlarmClock,
  },
  {
    key: "dose_status_updates_enabled",
    title: "Dose Status Updates",
    description: "Updates when a dose is marked as taken or skipped.",
    icon: Activity,
  },
  {
    key: "caregiver_alerts_enabled",
    title: "Caregiver Alerts",
    description: "Notifications intended for connected caregivers.",
    icon: HeartHandshake,
  },
  {
    key: "low_stock_alerts_enabled",
    title: "Low Stock Alerts",
    description: "Alerts when medicine inventory reaches its low-stock threshold.",
    icon: Package,
  },
  {
    key: "refill_reminders_enabled",
    title: "Refill Reminders",
    description: "Reminders based on estimated medicine depletion and refill dates.",
    icon: RefreshCw,
  },
  {
    key: "schedule_updates_enabled",
    title: "Schedule Updates",
    description: "Notifications when dosage schedules are created or changed.",
    icon: CalendarClock,
  },
];

function SettingsToggle({ checked, onChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={`notification-switch ${checked ? "is-enabled" : ""}`}
      onClick={() => onChange(!checked)}
    >
      <span />
    </button>
  );
}

function SettingRow({ setting, value, onChange }) {
  const Icon = setting.icon;

  return (
    <div className="notification-setting-row">
      <div className="notification-setting-icon">
        <Icon size={19} />
      </div>

      <div className="notification-setting-copy">
        <h3>{setting.title}</h3>
        <p>{setting.description}</p>
      </div>

      <div className="notification-setting-control">
        <span className={value ? "notification-enabled-label" : "notification-disabled-label"}>
          {value ? "Enabled" : "Disabled"}
        </span>

        <SettingsToggle
          checked={Boolean(value)}
          onChange={onChange}
          label={setting.title}
        />
      </div>
    </div>
  );
}

export default function NotificationSettings() {
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [savedSettings, setSavedSettings] = useState(DEFAULT_SETTINGS);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadSettings = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setError("");
      setSuccess("");

      const response = await api.get("/admin/notification-settings/");

      const data = response.data?.settings || response.data || {};

      const normalized = Object.keys(DEFAULT_SETTINGS).reduce(
        (result, key) => {
          result[key] =
            typeof data[key] === "boolean"
              ? data[key]
              : DEFAULT_SETTINGS[key];

          return result;
        },
        {}
      );

      setSettings(normalized);
      setSavedSettings(normalized);
    } catch (err) {
      console.error("Failed to load notification settings:", err);

      setError(
        err.response?.data?.detail ||
        "Unable to load notification settings. Please try again."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const hasChanges = useMemo(
    () => JSON.stringify(settings) !== JSON.stringify(savedSettings),
    [settings, savedSettings]
  );

  const enabledCategories = useMemo(
    () => CATEGORIES.filter((item) => settings[item.key]).length,
    [settings]
  );

  const updateSetting = (key, value) => {
    setSettings((previous) => ({
      ...previous,
      [key]: value,
    }));

    setSuccess("");
    setError("");
  };

  const saveSettings = async () => {
    if (!hasChanges || saving) return;

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      const changedSettings = Object.keys(settings).reduce(
        (result, key) => {
          if (settings[key] !== savedSettings[key]) {
            result[key] = settings[key];
          }

          return result;
        },
        {}
      );

      const response = await api.patch(
        "/admin/notification-settings/",
        changedSettings
      );

      const returnedSettings =
        response.data?.settings || {
          ...savedSettings,
          ...changedSettings,
        };

      const normalized = Object.keys(DEFAULT_SETTINGS).reduce(
        (result, key) => {
          result[key] =
            typeof returnedSettings[key] === "boolean"
              ? returnedSettings[key]
              : DEFAULT_SETTINGS[key];

          return result;
        },
        {}
      );

      setSettings(normalized);
      setSavedSettings(normalized);
      setSuccess(
        response.data?.message ||
        "Notification settings saved successfully."
      );
    } catch (err) {
      console.error("Failed to save notification settings:", err);

      setError(
        err.response?.data?.detail ||
        err.response?.data?.message ||
        "Unable to save notification settings. Please try again."
      );
    } finally {
      setSaving(false);
    }
  };

  const resetChanges = () => {
    setSettings(savedSettings);
    setError("");
    setSuccess("");
  };

  const setAllCategories = (enabled) => {
    setSettings((previous) => {
      const updated = { ...previous };

      CATEGORIES.forEach((item) => {
        updated[item.key] = enabled;
      });

      return updated;
    });

    setSuccess("");
    setError("");
  };

  if (loading) {
    return (
      <div className="dashboard-content admin-notification-settings-page">
        <ModuleHeader
          badge="ADMINISTRATION"
          title="Notification Settings"
          description="Configure platform-wide notification channels and alert categories."
          icon={Bell}
        />

        <div className="notification-settings-state">
          <LoaderCircle className="notification-spin" size={30} />
          <p>Loading notification settings...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="dashboard-content admin-notification-settings-page">
      <ModuleHeader
        badge="ADMINISTRATION"
        title="Notification Settings"
        description="Configure platform-wide notification channels and alert categories."
        icon={Bell}
        actions={
          <button
            type="button"
            className="refresh-button"
            onClick={() => loadSettings(true)}
            disabled={refreshing || saving}
          >
            <RefreshCw
              size={16}
              className={refreshing ? "notification-spin" : ""}
            />
            {refreshing ? "Refreshing..." : "Refresh"}
          </button>
        }
      />

      {error && (
        <div className="notification-feedback notification-feedback-error">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="notification-feedback notification-feedback-success">
          <CheckCircle2 size={18} />
          <span>{success}</span>
        </div>
      )}

      <section className="notification-overview-card">
        <div className="notification-overview-icon">
          <ShieldCheck size={25} />
        </div>

        <div className="notification-overview-copy">
          <h2>Platform Notification Controls</h2>
          <p>
            Manage which notification channels and categories are enabled
            across PillSync. These settings are global platform controls.
          </p>
        </div>

        <div className="notification-overview-status">
          <span className="notification-status-dot" />
          <span>Configuration</span>
          <strong>{enabledCategories} / {CATEGORIES.length} categories enabled</strong>
        </div>
      </section>

      <section className="notification-settings-panel">
        <div className="notification-section-heading">
          <div>
            <span className="notification-section-eyebrow">
              DELIVERY CHANNELS
            </span>
            <h2>Notification Channels</h2>
            <p>Control the delivery methods available across the platform.</p>
          </div>
        </div>

        <div className="notification-setting-list">
          {CHANNELS.map((item) => (
            <SettingRow
              key={item.key}
              setting={item}
              value={settings[item.key]}
              onChange={(value) => updateSetting(item.key, value)}
            />
          ))}
        </div>
      </section>

      <section className="notification-settings-panel">
        <div className="notification-section-heading notification-category-heading">
          <div>
            <span className="notification-section-eyebrow">
              ALERT CONFIGURATION
            </span>
            <h2>Notification Categories</h2>
            <p>
              Enable or disable specific types of notifications generated by
              PillSync.
            </p>
          </div>

          <div className="notification-category-actions">
            <button
              type="button"
              onClick={() => setAllCategories(true)}
            >
              Enable All
            </button>
            <button
              type="button"
              onClick={() => setAllCategories(false)}
            >
              Disable All
            </button>
          </div>
        </div>

        <div className="notification-setting-list">
          {CATEGORIES.map((item) => (
            <SettingRow
              key={item.key}
              setting={item}
              value={settings[item.key]}
              onChange={(value) => updateSetting(item.key, value)}
            />
          ))}
        </div>
      </section>

      <section className="notification-save-panel">
        <div className="notification-save-copy">
          <strong>
            {hasChanges ? "You have unsaved changes" : "All changes are saved"}
          </strong>
          <span>
            {hasChanges
              ? "Save your configuration to apply the updated settings."
              : "Your current configuration matches the saved settings."}
          </span>
        </div>

        <div className="notification-save-actions">
          <button
            type="button"
            className="notification-reset-button"
            onClick={resetChanges}
            disabled={!hasChanges || saving}
          >
            <RotateCcw size={15} />
            Reset
          </button>

          <button
            type="button"
            className="notification-save-button"
            onClick={saveSettings}
            disabled={!hasChanges || saving}
          >
            {saving ? (
              <LoaderCircle size={16} className="notification-spin" />
            ) : (
              <Save size={16} />
            )}
            {saving ? "Saving..." : "Save Changes"}
          </button>
        </div>
      </section>

      <div className="notification-settings-note">
        <AlertCircle size={16} />
        <p>
          These are global settings. A disabled delivery channel or category
          should prevent the corresponding notification from being dispatched
          once the backend notification service enforces these controls.
        </p>
      </div>
    </div>
  );
}
