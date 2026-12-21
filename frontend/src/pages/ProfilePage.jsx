import { useEffect, useState } from "react";
import api from "../api";
import { useAuth } from "../auth/AuthContext";
import Icon from "../components/Icon";

const patientFields = [
  ["date_of_birth", "Date of birth", "date"],
  ["phone", "Phone number", "tel"],
  ["address", "Address", "text"],
  ["emergency_contact_name", "Emergency contact name", "text"],
  ["emergency_contact_phone", "Emergency contact phone", "tel"],
];
const caregiverFields = [
  ["phone", "Phone number", "tel"],
  ["relationship_to_patient", "Relationship to patient", "text"],
  ["professional_license", "Professional license (optional)", "text"],
  ["bio", "About you", "textarea"],
];

export default function ProfilePage() {
  const { user, token, updateUser, logout } = useAuth();
  const [form, setForm] = useState({});
  const [account, setAccount] = useState({
    full_name: user.full_name,
    email: user.email,
  });
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const fields =
    user?.role === "patient"
      ? patientFields
      : user?.role === "caregiver"
        ? caregiverFields
        : [];

  useEffect(() => {
    let active = true;
    api
      .get("/profiles/me", {
        headers: { Authorization: `Bearer ${token}` },
      })
      .then(({ data }) => {
        if (!active) return;
        const existing =
          user.role === "patient" ? data.patient_profile : data.caregiver_profile;
        setForm(
          Object.fromEntries(
            fields.map(([name]) => [name, existing?.[name] || ""]),
          ),
        );
      })
      .catch((requestError) => {
        if (active) {
          setError(
            requestError.response?.data?.detail || "Could not load your profile.",
          );
        }
      })
      .finally(() => {
        if (active) setLoadingProfile(false);
      });
    return () => {
      active = false;
    };
  }, [token, user, user?.role]);

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    setError("");
    try {
      await api.put(`/profiles/me/${user.role}`, form, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setMessage("Your profile has been saved.");
    } catch (requestError) {
      setError(
        requestError.response?.data?.detail || "Could not save your profile.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleAccountSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    setError("");
    try {
      const updatedUser = await updateUser(account);
      setAccount({
        full_name: updatedUser.full_name,
        email: updatedUser.email,
      });
      setMessage("Your account details have been saved.");
    } catch (requestError) {
      setError(
        requestError.response?.data?.detail || "Could not save your account.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleLogout() {
    setError("");
    try {
      await logout();
    } catch (requestError) {
      setError(
        requestError.response?.data?.detail ||
          "Could not securely sign out. Please try again.",
      );
    }
  }

  if (!user) return null;

  return (
    <section className="profile-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">YOUR ACCOUNT</p>
          <h1>Profile</h1>
          <p className="intro">Manage your account and personal care information.</p>
        </div>
        <button className="button-secondary profile-signout" onClick={handleLogout}>
          <Icon name="arrowUpRight" size={16} /> Sign out
        </button>
      </div>
      {message && <p className="success-message">{message}</p>}
      {error && <p className="error-message">{error}</p>}
      {loadingProfile && <p className="loading-message">Loading your profile…</p>}
      <div className="profile-grid">
        <div className="panel profile-summary">
          <span className="profile-avatar">{user.full_name?.slice(0, 1) || "P"}</span>
          <div className="profile-summary-copy">
            <strong>{user.full_name}</strong>
            <span>{user.email}</span>
            <span className="role-pill">{user.role}</span>
          </div>
          <span className="profile-summary-icon"><Icon name="user" size={20} /></span>
        </div>
        <form className="panel form-stack" onSubmit={handleAccountSubmit}>
          <div className="form-panel-heading">
            <span className="section-icon"><Icon name="user" size={18} /></span>
            <div><p className="eyebrow">ACCOUNT</p><h2>Account details</h2></div>
          </div>
          <label>
            Full name
            <input
              autoComplete="name"
              minLength="2"
              maxLength="100"
              required
              value={account.full_name}
              onChange={(event) =>
                setAccount({ ...account, full_name: event.target.value })
              }
            />
          </label>
          <label>
            Email address
            <input
              type="email"
              autoComplete="email"
              required
              value={account.email}
              onChange={(event) =>
                setAccount({ ...account, email: event.target.value })
              }
            />
          </label>
          <button className="button-primary" disabled={saving}>
            {saving ? "Saving…" : "Save account"}
          </button>
        </form>
        {fields.length > 0 ? (
          <form className="panel form-stack profile-details" onSubmit={handleSubmit}>
            <div className="form-panel-heading">
              <span className="section-icon"><Icon name="activity" size={18} /></span>
              <div>
                <p className="eyebrow">PERSONAL INFORMATION</p>
                <h2>{user.role === "patient" ? "Patient details" : "Caregiver details"}</h2>
              </div>
            </div>
            {fields.map(([name, label, type]) => (
              <label key={name}>
                {label}
                {type === "textarea" ? (
                  <textarea
                    rows="4"
                    maxLength="2000"
                    value={form[name] || ""}
                    onChange={(event) =>
                      setForm({ ...form, [name]: event.target.value })
                    }
                  />
                ) : (
                  <input
                    type={type}
                    value={form[name] || ""}
                    onChange={(event) =>
                      setForm({ ...form, [name]: event.target.value })
                    }
                  />
                )}
              </label>
            ))}
            <button className="button-primary" disabled={saving || loadingProfile}>
              {saving ? "Saving…" : "Save profile"}
            </button>
          </form>
        ) : (
          <div className="panel profile-details admin-profile-note">
            <span className="section-icon"><Icon name="people" size={19} /></span>
            <div><h2>Administrator access</h2><p className="intro">Account access is managed by the platform team.</p></div>
          </div>
        )}
      </div>
    </section>
  );
}
