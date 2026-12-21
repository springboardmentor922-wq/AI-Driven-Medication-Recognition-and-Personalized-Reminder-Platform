import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Settings,
  ShieldCheck,
  Wrench,
  UserPlus,
  Users,
  RefreshCw,
  Save,
  RotateCcw,
  AlertCircle,
  CheckCircle2,
  LoaderCircle,
  LockKeyhole,
  Info,
} from "lucide-react";

import api from "../api/client";
import ModuleHeader from "../components/ModuleHeader";
import "./SystemSettings.css";

const DEFAULT_SETTINGS = {
  maintenance_mode: false,
  maintenance_message:
    "PillSync is temporarily under maintenance. Please try again later.",
  allow_patient_registration: true,
  allow_caregiver_registration: true,
};

function SettingsToggle({ checked, onChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={`system-switch ${checked ? "is-enabled" : ""}`}
      onClick={() => onChange(!checked)}
    >
      <span />
    </button>
  );
}

function SettingRow({
  icon: Icon,
  title,
  description,
  checked,
  onChange,
  enabledText = "Enabled",
  disabledText = "Disabled",
  warning = false,
}) {
  return (
    <div className="system-setting-row">
      <div className={`system-setting-icon ${warning ? "system-warning-icon" : ""}`}>
        <Icon size={20} />
      </div>

      <div className="system-setting-copy">
        <h3>{title}</h3>
        <p>{description}</p>
      </div>

      <div className="system-setting-control">
        <span className={checked ? "system-enabled-label" : "system-disabled-label"}>
          {checked ? enabledText : disabledText}
        </span>

        <SettingsToggle
          checked={checked}
          onChange={onChange}
          label={title}
        />
      </div>
    </div>
  );
}

export default function SystemSettings() {
  const [invitationEmail, setInvitationEmail] = useState("");
  const [sendingInvitation, setSendingInvitation] = useState(false);
  const [invitationMessage, setInvitationMessage] = useState("");
  const [invitationError, setInvitationError] = useState("");
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [savedSettings, setSavedSettings] = useState(DEFAULT_SETTINGS);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);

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

      const response = await api.get("/admin/system/");
      const data = response.data?.settings || response.data || {};

      const normalized = {
        maintenance_mode:
          typeof data.maintenance_mode === "boolean"
            ? data.maintenance_mode
            : DEFAULT_SETTINGS.maintenance_mode,

        maintenance_message:
          typeof data.maintenance_message === "string"
            ? data.maintenance_message
            : DEFAULT_SETTINGS.maintenance_message,

        allow_patient_registration:
          typeof data.allow_patient_registration === "boolean"
            ? data.allow_patient_registration
            : DEFAULT_SETTINGS.allow_patient_registration,

        allow_caregiver_registration:
          typeof data.allow_caregiver_registration === "boolean"
            ? data.allow_caregiver_registration
            : DEFAULT_SETTINGS.allow_caregiver_registration,
      };

      setSettings(normalized);
      setSavedSettings(normalized);
    } catch (err) {
      console.error("Failed to load system settings:", err);

      setError(
        err.response?.data?.detail ||
          "Unable to load system settings. Please try again."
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

  const updateSetting = (key, value) => {
    setSettings((previous) => ({
      ...previous,
      [key]: value,
    }));

    setError("");
    setSuccess("");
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

      const response = await api.patch("/admin/system/", changedSettings);

      const returnedSettings =
        response.data?.settings || {
          ...savedSettings,
          ...changedSettings,
        };

      const normalized = {
        maintenance_mode:
          typeof returnedSettings.maintenance_mode === "boolean"
            ? returnedSettings.maintenance_mode
            : settings.maintenance_mode,

        maintenance_message:
          typeof returnedSettings.maintenance_message === "string"
            ? returnedSettings.maintenance_message
            : settings.maintenance_message,

        allow_patient_registration:
          typeof returnedSettings.allow_patient_registration === "boolean"
            ? returnedSettings.allow_patient_registration
            : settings.allow_patient_registration,

        allow_caregiver_registration:
          typeof returnedSettings.allow_caregiver_registration === "boolean"
            ? returnedSettings.allow_caregiver_registration
            : settings.allow_caregiver_registration,
      };

      setSettings(normalized);
      setSavedSettings(normalized);

      setSuccess(
        response.data?.message || "System settings saved successfully."
      );
    } catch (err) {
      console.error("Failed to save system settings:", err);

      setError(
        err.response?.data?.detail ||
          err.response?.data?.message ||
          "Unable to save system settings. Please try again."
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
  const sendAdminInvitation = async (event) => {
  event.preventDefault();

  if (sendingInvitation) return;

  try {
    setSendingInvitation(true);
    setInvitationError("");
    setInvitationMessage("");

    const response = await api.post("/admin/invitations/", {
      email: invitationEmail.trim().toLowerCase(),
    });

    setInvitationMessage(
      response.data?.message ||
        "Admin activation code sent successfully."
    );

    setInvitationEmail("");
  } catch (err) {
    console.error("Admin invitation failed:", err);

    const data = err.response?.data;

    setInvitationError(
      data?.detail ||
        data?.message ||
        "Unable to send Admin activation code. Please try again."
    );
  } finally {
    setSendingInvitation(false);
  }
};
  if (loading) {
    return (
      <div className="dashboard-content admin-system-settings-page">
        <ModuleHeader
          badge="ADMINISTRATION"
          title="System Settings"
          description="Manage maintenance mode and platform registration controls."
          icon={Settings}
        />

        <div className="system-settings-state">
          <LoaderCircle className="system-spin" size={30} />
          <p>Loading system settings...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="dashboard-content admin-system-settings-page">
      <ModuleHeader
        badge="ADMINISTRATION"
        title="System Settings"
        description="Manage maintenance mode and platform registration controls."
        icon={Settings}
        actions={
          <button
            type="button"
            className="refresh-button"
            onClick={() => loadSettings(true)}
            disabled={refreshing || saving}
          >
            <RefreshCw
              size={16}
              className={refreshing ? "system-spin" : ""}
            />
            {refreshing ? "Refreshing..." : "Refresh"}
          </button>
        }
      />

      {error && (
        <div className="system-feedback system-feedback-error">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="system-feedback system-feedback-success">
          <CheckCircle2 size={18} />
          <span>{success}</span>
        </div>
      )}

      <section
        className={`system-maintenance-banner ${
          settings.maintenance_mode ? "maintenance-active" : ""
        }`}
      >
        <div className="system-maintenance-icon">
          <Wrench size={24} />
        </div>

        <div className="system-maintenance-copy">
          <span className="system-section-eyebrow">PLATFORM AVAILABILITY</span>
          <h2>
            {settings.maintenance_mode
              ? "Maintenance Mode Enabled"
              : "Platform Operational"}
          </h2>
          <p>
            {settings.maintenance_mode
              ? "Maintenance mode is selected. Save your changes to apply the configuration."
              : "Maintenance mode is currently disabled in the saved configuration."}
          </p>
        </div>

        <span
          className={`system-status-pill ${
            settings.maintenance_mode ? "system-status-warning" : "system-status-active"
          }`}
        >
          {settings.maintenance_mode ? "Maintenance" : "Operational"}
        </span>
      </section>

      <section className="system-settings-panel">
        <div className="system-section-heading">
          <div>
            <span className="system-section-eyebrow">MAINTENANCE CONTROL</span>
            <h2>Platform Maintenance</h2>
            <p>
              Configure platform maintenance mode and the message displayed
              during maintenance.
            </p>
          </div>
        </div>

        <SettingRow
          icon={Wrench}
          title="Maintenance Mode"
          description="Enable this setting to place the platform into maintenance mode."
          checked={settings.maintenance_mode}
          onChange={(value) => updateSetting("maintenance_mode", value)}
          enabledText="Enabled"
          disabledText="Disabled"
          warning
        />

        <div className="system-message-field">
          <label htmlFor="maintenance-message">
            Maintenance Message
          </label>

          <textarea
            id="maintenance-message"
            rows={4}
            maxLength={1000}
            value={settings.maintenance_message}
            onChange={(event) =>
              updateSetting("maintenance_message", event.target.value)
            }
            placeholder="Enter the message users should see during maintenance..."
          />

          <div className="system-message-footer">
            <span>
              This message will be used when maintenance mode is enforced.
            </span>
            <span>{settings.maintenance_message.length}/1000</span>
          </div>
        </div>
      </section>

      <section className="system-settings-panel">
        <div className="system-section-heading">
          <div>
            <span className="system-section-eyebrow">ACCOUNT ACCESS</span>
            <h2>Registration Controls</h2>
            <p>
              Decide which account types can register on the PillSync platform.
            </p>
          </div>
        </div>

        <div className="system-registration-info">
          <Info size={17} />
          <p>
            Disabling registration prevents new accounts of that role from
            being created. It does not deactivate or delete existing accounts.
          </p>
        </div>

        <SettingRow
          icon={UserPlus}
          title="Patient Registration"
          description="Allow new patients to create PillSync accounts."
          checked={settings.allow_patient_registration}
          onChange={(value) =>
            updateSetting("allow_patient_registration", value)
          }
          enabledText="Allowed"
          disabledText="Blocked"
        />

        <SettingRow
          icon={Users}
          title="Caregiver Registration"
          description="Allow new caregivers to create PillSync accounts."
          checked={settings.allow_caregiver_registration}
          onChange={(value) =>
            updateSetting("allow_caregiver_registration", value)
          }
          enabledText="Allowed"
          disabledText="Blocked"
        />
      </section>
      
<section className="system-settings-panel">
  <div className="system-section-heading">
    <div>
      <span className="system-section-eyebrow">
        ADMINISTRATOR ACCESS
      </span>
      <h2>Admin Account Invitations</h2>
      <p>
        Invite a new administrator to create a PillSync Admin account.
        The activation code will be delivered to their email address.
      </p>
    </div>
  </div>

  <form onSubmit={sendAdminInvitation}>
    <div className="system-message-field">
      <label htmlFor="admin-invitation-email">
        Prospective Admin Email Address
      </label>

      <input
        id="admin-invitation-email"
        type="email"
        value={invitationEmail}
        onChange={(event) => {
          setInvitationEmail(event.target.value);
          setInvitationError("");
          setInvitationMessage("");
        }}
        placeholder="Enter the new administrator's email"
        required
        maxLength={254}
      />

      <div className="system-message-footer">
        <span>
          The activation code will only work with this email address.
        </span>
        <span>48-hour validity</span>
      </div>
    </div>

    {invitationError && (
      <div className="system-feedback system-feedback-error">
        <AlertCircle size={18} />
        <span>{invitationError}</span>
      </div>
    )}

    {invitationMessage && (
      <div className="system-feedback system-feedback-success">
        <CheckCircle2 size={18} />
        <span>{invitationMessage}</span>
      </div>
    )}

    <button
      type="submit"
      className="system-save-button"
      disabled={sendingInvitation || !invitationEmail.trim()}
    >
      {sendingInvitation ? (
        <LoaderCircle size={16} className="system-spin" />
      ) : (
        <ShieldCheck size={16} />
      )}

      {sendingInvitation
        ? "Sending Activation Code..."
        : "Send Admin Activation Code"}
    </button>
  </form>
</section>

      <section className="system-security-note">
        <LockKeyhole size={19} />
        <div>
          <strong>Administrative controls</strong>
          <p>
            These settings are intended to be enforced by the backend. The
            frontend controls alone do not restrict registrations or platform
            API access.
          </p>
        </div>
      </section>

      <section className="system-save-panel">
        <div className="system-save-copy">
          <strong>
            {hasChanges ? "You have unsaved changes" : "All changes are saved"}
          </strong>
          <span>
            {hasChanges
              ? "Save your configuration to update the platform settings."
              : "Your current configuration matches the saved settings."}
          </span>
        </div>

        <div className="system-save-actions">
          <button
            type="button"
            className="system-reset-button"
            onClick={resetChanges}
            disabled={!hasChanges || saving}
          >
            <RotateCcw size={15} />
            Reset
          </button>

          <button
            type="button"
            className="system-save-button"
            onClick={saveSettings}
            disabled={!hasChanges || saving}
          >
            {saving ? (
              <LoaderCircle size={16} className="system-spin" />
            ) : (
              <Save size={16} />
            )}
            {saving ? "Saving..." : "Save Changes"}
          </button>
        </div>
      </section>
    </div>
  );
}