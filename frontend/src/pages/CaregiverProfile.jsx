
import { useEffect, useState } from "react";
import {
  UserRound,
  Mail,
  ShieldCheck,
  Phone,
  MapPin,
  HeartHandshake,
  Pencil,
  Plus,
  Save,
  X,
  UserRoundCheck,
} from "lucide-react";

import { useAuth } from "../context/AuthContext";
import DashboardLayout from "../components/DashboardLayout";

import {
  getCaregiverProfile,
  createCaregiverProfile,
  updateCaregiverProfile,
} from "../services/profileService";

function CaregiverProfile() {
  const { user } = useAuth();

  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);

  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [relationship, setRelationship] = useState("");

  const fetchProfile = async () => {
    try {
      setError("");

      const data = await getCaregiverProfile();

      setProfile(data);
      setPhone(data?.phone || "");
      setAddress(data?.address || "");
      setRelationship(data?.relationship || "");
    } catch (err) {
      if (err.response?.status === 404) {
        setProfile(null);
        setError("");
      } else {
        setError(
          err.response?.data?.detail ||
            "Unable to load caregiver profile."
        );
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProfile();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();

    try {
      setSaving(true);
      setError("");
      setMessage("");

      const profileData = {
        phone: phone.trim() || null,
        address: address.trim() || null,
        relationship: relationship.trim() || null,
      };

      if (profile) {
        await updateCaregiverProfile(profileData);
        setMessage("Caregiver profile updated successfully.");
      } else {
        await createCaregiverProfile(profileData);
        setMessage("Caregiver profile created successfully.");
      }

      setEditing(false);
      await fetchProfile();
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          "Unable to save caregiver profile."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = () => {
    setPhone(profile?.phone || "");
    setAddress(profile?.address || "");
    setRelationship(profile?.relationship || "");
    setMessage("");
    setError("");
    setEditing(true);
  };

  const handleCancel = () => {
    setPhone(profile?.phone || "");
    setAddress(profile?.address || "");
    setRelationship(profile?.relationship || "");
    setEditing(false);
    setError("");
  };

  return (
    <DashboardLayout
      title="My Profile"
      subtitle="View and manage your caregiver information"
    >
      <div className="profile-welcome">
        <div className="profile-welcome-avatar">
          <UserRound size={30} />
        </div>

        <div>
          <h2>{user?.full_name || "Caregiver"}</h2>
          <p>Manage your personal and caregiver details</p>
          <span className="profile-role-badge">
            <ShieldCheck size={14} />
            Caregiver Account
          </span>
        </div>
      </div>

      {message && (
        <div className="success-message">{message}</div>
      )}

      {error && (
        <div className="error-message">{error}</div>
      )}

      {loading ? (
        <div className="profile-section-card">
          <p>Loading caregiver details...</p>
        </div>
      ) : (
        <div className="profile-page-grid">
          <section className="profile-section-card">
            <div className="profile-section-heading">
              <div>
                <h3>Account Information</h3>
                <p>Your registered account details</p>
              </div>
              <UserRoundCheck size={22} />
            </div>

            <div className="profile-account-details">
              <div className="profile-detail-row">
                <div className="profile-detail-icon">
                  <UserRound size={18} />
                </div>
                <div>
                  <span>Full Name</span>
                  <strong>{user?.full_name || "Not available"}</strong>
                </div>
              </div>

              <div className="profile-detail-row">
                <div className="profile-detail-icon">
                  <Mail size={18} />
                </div>
                <div>
                  <span>Email Address</span>
                  <strong>{user?.email || "Not available"}</strong>
                </div>
              </div>

              <div className="profile-detail-row">
                <div className="profile-detail-icon">
                  <ShieldCheck size={18} />
                </div>
                <div>
                  <span>Account Role</span>
                  <strong>Caregiver</strong>
                </div>
              </div>
            </div>
          </section>

          <section className="profile-section-card">
            <div className="profile-section-heading">
              <div>
                <h3>Caregiver Details</h3>
                <p>Your additional personal information</p>
              </div>
              <HeartHandshake size={22} />
            </div>

            {!profile && !editing && (
              <div className="profile-empty-state">
                <div className="profile-empty-icon">
                  <UserRound size={28} />
                </div>
                <h4>Profile not created yet</h4>
                <p>
                  Add your contact information and relationship
                  details to complete your caregiver profile.
                </p>

                <button
                  className="btn-primary"
                  onClick={() => {
                    setMessage("");
                    setError("");
                    setEditing(true);
                  }}
                >
                  <Plus size={17} />
                  Create Caregiver Profile
                </button>
              </div>
            )}

            {profile && !editing && (
              <>
                <div className="profile-detail-grid">
                  <div className="profile-info-item">
                    <div className="profile-info-label">
                      <Phone size={16} />
                      Phone Number
                    </div>
                    <strong>{profile.phone || "Not provided"}</strong>
                  </div>

                  <div className="profile-info-item">
                    <div className="profile-info-label">
                      <HeartHandshake size={16} />
                      Relationship
                    </div>
                    <strong>
                      {profile.relationship || "Not provided"}
                    </strong>
                  </div>

                  <div className="profile-info-item full-width">
                    <div className="profile-info-label">
                      <MapPin size={16} />
                      Address
                    </div>
                    <strong>{profile.address || "Not provided"}</strong>
                  </div>
                </div>

                <button
                  className="btn-primary profile-edit-button"
                  onClick={handleEdit}
                >
                  <Pencil size={16} />
                  Edit Profile
                </button>
              </>
            )}

            {editing && (
              <form
                className="modern-profile-form"
                onSubmit={handleSubmit}
              >
                <div className="form-field">
                  <label htmlFor="caregiver-phone">
                    Phone Number
                  </label>
                  <input
                    id="caregiver-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Enter phone number"
                  />
                </div>

                <div className="form-field">
                  <label htmlFor="caregiver-relationship">
                    Relationship
                  </label>
                  <input
                    id="caregiver-relationship"
                    type="text"
                    value={relationship}
                    onChange={(e) => setRelationship(e.target.value)}
                    placeholder="Example: Family member, Nurse"
                  />
                </div>

                <div className="form-field full-width">
                  <label htmlFor="caregiver-address">
                    Address
                  </label>
                  <textarea
                    id="caregiver-address"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Enter your address"
                    rows={3}
                  />
                </div>

                <div className="profile-form-actions">
                  <button
                    type="submit"
                    className="btn-primary"
                    disabled={saving}
                  >
                    <Save size={16} />
                    {saving
                      ? "Saving..."
                      : profile
                        ? "Update Profile"
                        : "Create Profile"}
                  </button>

                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={handleCancel}
                    disabled={saving}
                  >
                    <X size={16} />
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </section>
        </div>
      )}
    </DashboardLayout>
  );
}

export default CaregiverProfile;
