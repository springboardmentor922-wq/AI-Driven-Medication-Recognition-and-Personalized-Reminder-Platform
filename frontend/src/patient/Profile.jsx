import ModuleHeader from "../components/ModuleHeader";
import { useCallback, useEffect, useState } from "react";
import {
  User,
  Mail,
  Phone,
  MapPin,
  Calendar,
  Heart,
  Users,
  Save,
  RefreshCw,
  AlertCircle,
  CheckCircle,
} from "lucide-react";
import api from "../api/client";

function getProfileValues(responseData) {
  // Backend returns { role: "...", profile: {...} }
  // Some other endpoints may return the fields directly.
  const data = responseData?.profile ?? responseData ?? {};

  const user = data?.user ?? {};
  const patient = data?.patient_profile ?? data?.patient ?? {};
  const caregiver = data?.caregiver_profile ?? data?.caregiver ?? {};

  const roleValue =
    responseData?.role?.name ??
    responseData?.role ??
    data?.role?.name ??
    data?.role ??
    user?.role ??
    "";

  return {
    first_name:
      data?.first_name ?? user?.first_name ?? "",
    last_name:
      data?.last_name ?? user?.last_name ?? "",
    email:
      data?.email ?? user?.email ?? "",
    phone_number:
      data?.phone_number ??
      user?.user_profile?.phone_number ??
      "",
    date_of_birth:
      data?.date_of_birth ?? patient?.date_of_birth ?? "",
    address:
      data?.address ??
      patient?.address ??
      caregiver?.address ??
      "",
    emergency_contact:
      data?.emergency_contact ??
      patient?.emergency_contact ??
      "",
    relationship:
      data?.relationship ?? caregiver?.relationship ?? "",
    role: roleValue,
  };
}

export default function Profile() {
  const [form, setForm] = useState({
    first_name: "",
    last_name: "",
    email: "",
    phone_number: "",
    date_of_birth: "",
    address: "",
    emergency_contact: "",
    relationship: "",
    role: "",
  });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const isPatient = form.role === "patient";
  const isCaregiver = form.role === "caregiver";

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError("");
    setSuccess("");

    try {
      const response = await api.get("/profile/me/");
      setForm(getProfileValues(response.data));
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          "Unable to load your profile. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const handleChange = (event) => {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));

    setSuccess("");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");

    const payload = {
      first_name: form.first_name.trim(),
      last_name: form.last_name.trim(),
      phone_number: form.phone_number.trim(),
      address: form.address.trim(),
    };

    if (isPatient) {
      payload.date_of_birth = form.date_of_birth || null;
      payload.emergency_contact = form.emergency_contact.trim();
    }

    if (isCaregiver) {
      payload.relationship = form.relationship.trim();
    }

    try {
      const response = await api.patch("/profile/me/", payload);

      // Refresh displayed fields from the server response.
      if (response.data && typeof response.data === "object") {
        setForm((previous) => ({
          ...previous,
          ...getProfileValues(response.data),
        }));
      }

      setSuccess("Your profile has been updated successfully.");
    } catch (err) {
      const data = err.response?.data;
      const firstFieldError =
        data && typeof data === "object"
          ? Object.entries(data).find(
              ([, value]) => Array.isArray(value) && value.length
            )
          : null;

      setError(
        firstFieldError
          ? `${firstFieldError[0]}: ${firstFieldError[1][0]}`
          : data?.detail ||
              "Profile update failed. Please check your information."
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <section className="dashboard-content">
        <div className="profile-loading">
          <RefreshCw className="profile-spin" size={25} />
          <p>Loading your profile...</p>
        </div>
      </section>
    );
  }

  return (
    <section className="dashboard-content">
      <ModuleHeader
  badge={
    isPatient
      ? "PATIENT WORKSPACE"
      : isCaregiver
        ? "CAREGIVER WORKSPACE"
        : "PILLSYNC WORKSPACE"
  }
  title="My Profile"
  description="Manage your personal details, contact information, and account settings."
  icon={User}
  actions={
    <button
      type="button"
      className="refresh-button"
      onClick={loadProfile}
      disabled={saving}
    >
      <RefreshCw size={16} />
      Refresh
    </button>
  }
/>

      {error && (
        <div className="profile-message profile-error">
          <AlertCircle size={18} />
          {error}
        </div>
      )}

      {success && (
        <div className="profile-message profile-success">
          <CheckCircle size={18} />
          {success}
        </div>
      )}

      <div className="profile-layout">
        <div className="dashboard-panel profile-summary">
          <div className="profile-avatar">
            <User size={35} />
          </div>

          <h2>
            {[form.first_name, form.last_name]
              .filter(Boolean)
              .join(" ") || "PillSync User"}
          </h2>

          <p>{form.email || "Email not available"}</p>

          <span className="profile-role">
            {form.role
              ? form.role.charAt(0).toUpperCase() + form.role.slice(1)
              : "User"}
          </span>

          <div className="profile-summary-divider" />

          <div className="profile-summary-item">
            <Mail size={17} />
            <span>{form.email || "No email available"}</span>
          </div>

          <div className="profile-summary-item">
            <Phone size={17} />
            <span>{form.phone_number || "No phone number added"}</span>
          </div>
        </div>

        <form
          className="dashboard-panel profile-form"
          onSubmit={handleSubmit}
        >
          <div className="profile-form-heading">
            <div>
              <h2>Personal information</h2>
              <p>Update the information associated with your account.</p>
            </div>
          </div>

          <div className="profile-fields-grid">
            <div className="profile-field">
              <label htmlFor="first_name">First name</label>
              <input
                id="first_name"
                name="first_name"
                value={form.first_name}
                onChange={handleChange}
                placeholder="Enter first name"
                maxLength={150}
              />
            </div>

            <div className="profile-field">
              <label htmlFor="last_name">Last name</label>
              <input
                id="last_name"
                name="last_name"
                value={form.last_name}
                onChange={handleChange}
                placeholder="Enter last name"
                maxLength={150}
              />
            </div>

            <div className="profile-field">
              <label htmlFor="email">Email address</label>
              <input
                id="email"
                name="email"
                type="email"
                value={form.email}
                disabled
              />
              <small>Email cannot be changed here.</small>
            </div>

            <div className="profile-field">
              <label htmlFor="phone_number">Phone number</label>
              <input
                id="phone_number"
                name="phone_number"
                type="tel"
                value={form.phone_number}
                onChange={handleChange}
                placeholder="Enter phone number"
                maxLength={15}
              />
            </div>

            {isPatient && (
              <>
                <div className="profile-field">
                  <label htmlFor="date_of_birth">Date of birth</label>
                  <input
                    id="date_of_birth"
                    name="date_of_birth"
                    type="date"
                    value={form.date_of_birth}
                    onChange={handleChange}
                  />
                </div>

                <div className="profile-field">
                  <label htmlFor="emergency_contact">
                    Emergency contact
                  </label>
                  <input
                    id="emergency_contact"
                    name="emergency_contact"
                    type="tel"
                    value={form.emergency_contact}
                    onChange={handleChange}
                    placeholder="Emergency contact number"
                    maxLength={15}
                  />
                </div>
              </>
            )}

            {isCaregiver && (
              <div className="profile-field">
                <label htmlFor="relationship">
                  Relationship with patient
                </label>
                <input
                  id="relationship"
                  name="relationship"
                  value={form.relationship}
                  onChange={handleChange}
                  placeholder="e.g. Parent, spouse, guardian"
                  maxLength={100}
                />
              </div>
            )}

            <div className="profile-field profile-full-width">
              <label htmlFor="address">Address</label>
              <textarea
                id="address"
                name="address"
                value={form.address}
                onChange={handleChange}
                placeholder="Enter your address"
                rows={3}
              />
            </div>
          </div>

          <div className="profile-form-footer">
            <span>
              <Heart size={15} />
              Keep your profile information up to date.
            </span>

            <button
              type="submit"
              className="primary-button"
              disabled={saving}
            >
              {saving ? (
                <>
                  <RefreshCw className="profile-spin" size={16} />
                  Saving...
                </>
              ) : (
                <>
                  <Save size={16} />
                  Save Changes
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
