
import { useEffect, useState } from "react";
import {
  UserRound,
  Mail,
  Phone,
  CalendarDays,
  MapPin,
  ShieldCheck,
  HeartPulse,
  Plus,
  Pencil,
  Trash2,
  X,
  ClipboardList,
} from "lucide-react";

import { useAuth } from "../context/AuthContext";
import DashboardLayout from "../components/DashboardLayout";

import {
  getPatientProfile,
  createPatientProfile,
  updatePatientProfile,
} from "../services/profileService";

import {
  getHealthConditions,
  addHealthCondition,
  updateHealthCondition,
  deleteHealthCondition,
} from "../services/healthConditionService";

function PatientProfile() {
  const { user } = useAuth();

  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [profileError, setProfileError] = useState("");
  const [profileMessage, setProfileMessage] = useState("");

  const [editingProfile, setEditingProfile] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);

  const [phone, setPhone] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [gender, setGender] = useState("");
  const [address, setAddress] = useState("");
  const [emergencyContact, setEmergencyContact] = useState("");

  const [conditions, setConditions] = useState([]);
  const [conditionsLoading, setConditionsLoading] = useState(true);
  const [conditionsError, setConditionsError] = useState("");

  const [conditionName, setConditionName] = useState("");
  const [diagnosisDate, setDiagnosisDate] = useState("");
  const [description, setDescription] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [conditionMessage, setConditionMessage] = useState("");

  const populateProfileForm = (data) => {
    setPhone(data?.phone || "");
    setDateOfBirth(data?.date_of_birth || "");
    setGender(data?.gender || "");
    setAddress(data?.address || "");
    setEmergencyContact(data?.emergency_contact || "");
  };

  const fetchProfile = async () => {
    try {
      const data = await getPatientProfile();
      setProfile(data);
      populateProfileForm(data);
      setProfileError("");
    } catch (err) {
      if (err.response?.status === 404) {
        setProfile(null);
        populateProfileForm(null);
        setProfileError("");
      } else {
        setProfileError(
          err.response?.data?.detail || "Unable to load patient profile."
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const fetchConditions = async () => {
    try {
      const data = await getHealthConditions();
      setConditions(data);
      setConditionsError("");
    } catch (err) {
      setConditionsError(
        err.response?.data?.detail || "Unable to load health conditions."
      );
    } finally {
      setConditionsLoading(false);
    }
  };

  useEffect(() => {
    fetchProfile();
    fetchConditions();
  }, []);

  const handleProfileSubmit = async (e) => {
    e.preventDefault();
    setProfileMessage("");

    const profileData = {
      phone: phone.trim() || null,
      date_of_birth: dateOfBirth || null,
      gender: gender || null,
      address: address.trim() || null,
      emergency_contact: emergencyContact.trim() || null,
    };

    try {
      setProfileSaving(true);

      if (profile) {
        await updatePatientProfile(profileData);
        setProfileMessage("Patient profile updated successfully.");
      } else {
        await createPatientProfile(profileData);
        setProfileMessage("Patient profile created successfully.");
      }

      setEditingProfile(false);
      await fetchProfile();
    } catch (err) {
      setProfileMessage(
        err.response?.data?.detail || "Unable to save patient profile."
      );
    } finally {
      setProfileSaving(false);
    }
  };

  const handleEditProfile = () => {
    populateProfileForm(profile);
    setEditingProfile(true);
    setProfileMessage("");
  };

  const handleCancelProfile = () => {
    populateProfileForm(profile);
    setEditingProfile(false);
    setProfileMessage("");
  };

  const resetConditionForm = () => {
    setConditionName("");
    setDiagnosisDate("");
    setDescription("");
    setEditingId(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setConditionMessage("");

    const trimmedName = conditionName.trim();

    if (!trimmedName) {
      setConditionMessage("Please enter a health condition name.");
      return;
    }

    const data = {
      condition_name: trimmedName,
      diagnosis_date: diagnosisDate || null,
      description: description.trim() || null,
    };

    try {
      setSaving(true);

      if (editingId) {
        await updateHealthCondition(editingId, data);
        setConditionMessage("Health condition updated successfully.");
      } else {
        await addHealthCondition(data);
        setConditionMessage("Health condition added successfully.");
      }

      resetConditionForm();
      await fetchConditions();
    } catch (err) {
      setConditionMessage(
        err.response?.data?.detail || "Unable to save health condition."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (condition) => {
    setEditingId(condition.id);
    setConditionName(condition.condition_name);
    setDiagnosisDate(condition.diagnosis_date || "");
    setDescription(condition.description || "");
    setConditionMessage("");
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Are you sure you want to delete this condition?")) {
      return;
    }

    try {
      await deleteHealthCondition(id);

      setConditions((previous) =>
        previous.filter((condition) => condition.id !== id)
      );

      setConditionMessage("Health condition deleted successfully.");

      if (editingId === id) {
        resetConditionForm();
      }
    } catch (err) {
      setConditionMessage(
        err.response?.data?.detail || "Unable to delete health condition."
      );
    }
  };

  return (
    <DashboardLayout
      title="My Profile"
      subtitle="Manage your personal and health information"
    >
      <div className="profile-welcome">
        <div className="profile-welcome-avatar">
          <UserRound size={32} />
        </div>
        <div>
          <span className="welcome-label">PATIENT ACCOUNT</span>
          <h2>{user?.full_name || "Patient"}</h2>
          <p>{user?.email || "Email not available"}</p>
        </div>
        <span className="profile-role-badge">
          <ShieldCheck size={14} /> Patient
        </span>
      </div>

      <div className="profile-page-grid">
        <section className="content-card profile-section-card">
          <div className="profile-section-heading">
            <div className="section-icon">
              <UserRound size={20} />
            </div>
            <div>
              <h3>Personal Information</h3>
              <p>Your registered account and personal details</p>
            </div>
          </div>

          <div className="profile-account-details">
            <div className="profile-detail-row">
              <div className="detail-icon"><UserRound size={17} /></div>
              <div>
                <span>Full Name</span>
                <strong>{user?.full_name || "Not available"}</strong>
              </div>
            </div>

            <div className="profile-detail-row">
              <div className="detail-icon"><Mail size={17} /></div>
              <div>
                <span>Email Address</span>
                <strong>{user?.email || "Not available"}</strong>
              </div>
            </div>

            <div className="profile-detail-row">
              <div className="detail-icon"><ShieldCheck size={17} /></div>
              <div>
                <span>Account Role</span>
                <strong>Patient</strong>
              </div>
            </div>
          </div>

          <div className="profile-divider" />

          {loading ? (
            <p className="profile-status-text">Loading patient details...</p>
          ) : (
            <>
              {profileError && (
                <div className="feedback-message error-message">
                  {profileError}
                </div>
              )}

              {!profileError && profile && !editingProfile && (
                <>
                  <div className="profile-subheading">
                    <h4>Additional Details</h4>
                    <button
                      className="edit-profile-button"
                      onClick={handleEditProfile}
                    >
                      <Pencil size={15} /> Edit Profile
                    </button>
                  </div>

                  <div className="profile-detail-grid">
                    <div className="profile-info-item">
                      <Phone size={17} />
                      <div>
                        <span>Phone Number</span>
                        <strong>{profile.phone || "Not provided"}</strong>
                      </div>
                    </div>

                    <div className="profile-info-item">
                      <CalendarDays size={17} />
                      <div>
                        <span>Date of Birth</span>
                        <strong>{profile.date_of_birth || "Not provided"}</strong>
                      </div>
                    </div>

                    <div className="profile-info-item">
                      <UserRound size={17} />
                      <div>
                        <span>Gender</span>
                        <strong>{profile.gender || "Not provided"}</strong>
                      </div>
                    </div>

                    <div className="profile-info-item">
                      <Phone size={17} />
                      <div>
                        <span>Emergency Contact</span>
                        <strong>{profile.emergency_contact || "Not provided"}</strong>
                      </div>
                    </div>

                    <div className="profile-info-item full-width">
                      <MapPin size={17} />
                      <div>
                        <span>Address</span>
                        <strong>{profile.address || "Not provided"}</strong>
                      </div>
                    </div>
                  </div>
                </>
              )}

              {!profileError && !profile && !editingProfile && (
                <div className="profile-empty-state">
                  <UserRound size={30} />
                  <h4>Profile not created yet</h4>
                  <p>Add your personal details to complete your patient profile.</p>
                  <button
                    className="primary-button"
                    onClick={() => setEditingProfile(true)}
                  >
                    <Plus size={16} /> Create Profile
                  </button>
                </div>
              )}

              {!profileError && editingProfile && (
                <>
                  <div className="profile-subheading">
                    <h4>{profile ? "Edit Profile" : "Create Patient Profile"}</h4>
                  </div>

                  <form
                    onSubmit={handleProfileSubmit}
                    className="modern-profile-form"
                  >
                    <div className="form-field">
                      <label htmlFor="phone">Phone Number</label>
                      <input
                        id="phone"
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        maxLength={20}
                      />
                    </div>

                    <div className="form-field">
                      <label htmlFor="dateOfBirth">Date of Birth</label>
                      <input
                        id="dateOfBirth"
                        type="date"
                        value={dateOfBirth}
                        onChange={(e) => setDateOfBirth(e.target.value)}
                      />
                    </div>

                    <div className="form-field">
                      <label htmlFor="gender">Gender</label>
                      <select
                        id="gender"
                        value={gender}
                        onChange={(e) => setGender(e.target.value)}
                      >
                        <option value="">Select Gender</option>
                        <option value="Male">Male</option>
                        <option value="Female">Female</option>
                        <option value="Other">Other</option>
                      </select>
                    </div>

                    <div className="form-field">
                      <label htmlFor="emergencyContact">Emergency Contact</label>
                      <input
                        id="emergencyContact"
                        type="tel"
                        value={emergencyContact}
                        onChange={(e) => setEmergencyContact(e.target.value)}
                        maxLength={20}
                      />
                    </div>

                    <div className="form-field full-width">
                      <label htmlFor="address">Address</label>
                      <textarea
                        id="address"
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        maxLength={255}
                        rows={3}
                      />
                    </div>

                    <div className="form-actions full-width">
                      <button
                        type="submit"
                        className="primary-button"
                        disabled={profileSaving}
                      >
                        {profileSaving
                          ? "Saving..."
                          : profile
                            ? "Update Profile"
                            : "Create Profile"}
                      </button>

                      {profile && (
                        <button
                          type="button"
                          className="secondary-button"
                          onClick={handleCancelProfile}
                          disabled={profileSaving}
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </form>
                </>
              )}

              {profileMessage && (
                <div className="feedback-message success-message">
                  {profileMessage}
                </div>
              )}
            </>
          )}
        </section>

        <section className="content-card profile-section-card">
          <div className="profile-section-heading">
            <div className="section-icon health-icon">
              <HeartPulse size={20} />
            </div>
            <div>
              <h3>My Health Conditions</h3>
              <p>Manage your self-reported health condition records</p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="modern-profile-form">
            <div className="form-field full-width">
              <label htmlFor="conditionName">Condition Name *</label>
              <input
                id="conditionName"
                type="text"
                value={conditionName}
                onChange={(e) => setConditionName(e.target.value)}
                placeholder="Enter condition name"
                maxLength={150}
                required
              />
            </div>

            <div className="form-field full-width">
              <label htmlFor="diagnosisDate">Diagnosis Date</label>
              <input
                id="diagnosisDate"
                type="date"
                value={diagnosisDate}
                onChange={(e) => setDiagnosisDate(e.target.value)}
              />
            </div>

            <div className="form-field full-width">
              <label htmlFor="conditionDescription">Description</label>
              <textarea
                id="conditionDescription"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Enter additional details (optional)"
                maxLength={500}
                rows={3}
              />
            </div>

            <div className="form-actions full-width">
              <button
                type="submit"
                className="primary-button"
                disabled={saving}
              >
                {saving
                  ? "Saving..."
                  : editingId
                    ? <><Pencil size={15} /> Update Condition</>
                    : <><Plus size={16} /> Add Health Condition</>}
              </button>

              {editingId && (
                <button
                  type="button"
                  className="secondary-button"
                  onClick={resetConditionForm}
                  disabled={saving}
                >
                  <X size={15} /> Cancel Edit
                </button>
              )}
            </div>
          </form>

          {conditionMessage && (
            <div className="feedback-message success-message">
              {conditionMessage}
            </div>
          )}

          {conditionsError && (
            <div className="feedback-message error-message">
              {conditionsError}
            </div>
          )}

          <div className="profile-divider" />

          <div className="saved-conditions-heading">
            <ClipboardList size={18} />
            <h4>Saved Health Conditions</h4>
            <span>{conditions.length}</span>
          </div>

          {conditionsLoading ? (
            <p className="profile-status-text">Loading health conditions...</p>
          ) : conditionsError ? (
            <p className="profile-status-text">
              Unable to display health conditions.
            </p>
          ) : conditions.length === 0 ? (
            <div className="profile-empty-state compact">
              <HeartPulse size={28} />
              <p>No health conditions have been added yet.</p>
            </div>
          ) : (
            <div className="condition-list">
              {conditions.map((condition) => (
                <article className="condition-item" key={condition.id}>
                  <div className="condition-item-heading">
                    <div className="condition-icon">
                      <HeartPulse size={18} />
                    </div>
                    <h4>{condition.condition_name}</h4>
                  </div>

                  <div className="condition-info">
                    <span>Diagnosis Date</span>
                    <strong>{condition.diagnosis_date || "Not provided"}</strong>
                  </div>

                  <div className="condition-info">
                    <span>Description</span>
                    <strong>{condition.description || "Not provided"}</strong>
                  </div>

                  <div className="condition-actions">
                    <button
                      className="edit-action"
                      type="button"
                      onClick={() => handleEdit(condition)}
                    >
                      <Pencil size={14} /> Edit
                    </button>

                    <button
                      className="delete-action"
                      type="button"
                      onClick={() => handleDelete(condition.id)}
                    >
                      <Trash2 size={14} /> Delete
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </DashboardLayout>
  );
}

export default PatientProfile;
