
import { useState } from "react";
import {
  Settings as SettingsIcon,
  Bell,
  Lock,
  Palette,
  UserRound,
  Save,
  CheckCircle,
} from "lucide-react";
import "./Settings.css";

const DEFAULT_SETTINGS = {
  notifications: true,
  emailAlerts: true,
  reminderAlerts: true,
  theme: "light",
};

function getSavedSettings() {
  try {
    const saved = localStorage.getItem("pillsync_settings");

    return saved
      ? { ...DEFAULT_SETTINGS, ...JSON.parse(saved) }
      : DEFAULT_SETTINGS;
  } catch (error) {
    console.error("Unable to load settings:", error);
    return DEFAULT_SETTINGS;
  }
}

function Settings() {
  const [settings, setSettings] = useState(getSavedSettings);
  const [savedMessage, setSavedMessage] = useState(false);

  const updateSetting = (key, value) => {
    setSettings((previous) => ({
      ...previous,
      [key]: value,
    }));

    setSavedMessage(false);
  };

  const handleSave = () => {
    try {
      localStorage.setItem(
        "pillsync_settings",
        JSON.stringify(settings)
      );

      document.documentElement.setAttribute(
        "data-theme",
        settings.theme
      );

      window.dispatchEvent(
        new Event("pillsync-settings-updated")
      );

      setSavedMessage(true);
    } catch (error) {
      console.error("Unable to save settings:", error);
      alert("Unable to save settings. Please try again.");
    }
  };

  return (
    <div className="settings-page">
      <div className="settings-header">
        <div>
          <h1>Settings</h1>
          <p>Manage your PillSync preferences.</p>
        </div>
        <SettingsIcon size={30} />
      </div>

      <div className="settings-card">
        <div className="settings-title">
          <UserRound />
          <div>
            <h2>Account Preferences</h2>
            <p>Manage your account preferences.</p>
          </div>
        </div>

        <p className="settings-note">
          To update your personal information, visit the Profile page.
        </p>
      </div>

      <div className="settings-card">
        <div className="settings-title">
          <Bell />
          <div>
            <h2>Notification Settings</h2>
            <p>Choose which notifications you want to receive.</p>
          </div>
        </div>

        <label className="settings-toggle">
          <span>Enable notifications</span>
          <input
            type="checkbox"
            checked={settings.notifications}
            onChange={(e) =>
              updateSetting("notifications", e.target.checked)
            }
          />
        </label>

        <label className="settings-toggle">
          <span>Email alerts</span>
          <input
            type="checkbox"
            checked={settings.emailAlerts}
            onChange={(e) =>
              updateSetting("emailAlerts", e.target.checked)
            }
            disabled={!settings.notifications}
          />
        </label>

        <label className="settings-toggle">
          <span>Medicine reminder alerts</span>
          <input
            type="checkbox"
            checked={settings.reminderAlerts}
            onChange={(e) =>
              updateSetting("reminderAlerts", e.target.checked)
            }
            disabled={!settings.notifications}
          />
        </label>
      </div>

      <div className="settings-card">
        <div className="settings-title">
          <Palette />
          <div>
            <h2>Appearance</h2>
            <p>Choose your preferred theme.</p>
          </div>
        </div>

        <select
          className="settings-select"
          value={settings.theme}
          onChange={(e) =>
            updateSetting("theme", e.target.value)
          }
        >
          <option value="light">Light Theme</option>
          <option value="dark">Dark Theme</option>
        </select>

        <p className="settings-note">
          Your selected theme will be applied throughout the dashboard
          when you save your settings.
        </p>
      </div>

      <div className="settings-card">
        <div className="settings-title">
          <Lock />
          <div>
            <h2>Security</h2>
            <p>Keep your account secure.</p>
          </div>
        </div>

        <p className="settings-note">
          Password management is available through the account
          authentication system.
        </p>
      </div>

      <div className="settings-save-area">
        <button
          className="settings-save-btn"
          onClick={handleSave}
        >
          <Save size={18} />
          Save Settings
        </button>

        {savedMessage && (
          <p className="settings-success">
            <CheckCircle size={17} />
            Settings saved successfully!
          </p>
        )}
      </div>
    </div>
  );
}

export default Settings;
