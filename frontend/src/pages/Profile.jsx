
import { useEffect, useState } from "react";
import { User, Save } from "lucide-react";
import api from "../services/api";
import { useAuth } from "../context/AuthContext";
import "./Profile.css";

function Profile() {
  const { user, setUser } = useAuth();

  const [form, setForm] = useState({
    full_name: user?.full_name || user?.name || "",
    date_of_birth: "",
    gender: "",
    phone: "",
    address: "",
  });

  const [profileExists, setProfileExists] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const loadProfile = async () => {
      try {
        const response = await api.get("/profiles/me");
        const data = response.data;

        setForm({
          full_name:
            data.full_name || user?.full_name || user?.name || "",
          date_of_birth: data.date_of_birth || "",
          gender: data.gender || "",
          phone: data.phone || "",
          address: data.address || "",
        });

        setProfileExists(true);
      } catch (err) {
        if (err.response?.status === 404) {
          setProfileExists(false);
        } else {
          setError("Unable to load profile details.");
        }
      }
    };

    loadProfile();
  }, [user?.name, user?.full_name]);

  const handleChange = (event) => {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    setLoading(true);
    setMessage("");
    setError("");

    try {
      const profileData = {
        full_name: form.full_name.trim(),
        date_of_birth: form.date_of_birth || null,
        gender: form.gender || null,
        phone: form.phone.trim() || null,
        address: form.address.trim() || null,
      };

      if (profileExists) {
        await api.put("/profiles/me", profileData);
      } else {
        await api.post("/profiles/", profileData);
        setProfileExists(true);
      }

      setUser((previous) => ({
        ...previous,
        name: form.full_name,
        full_name: form.full_name,
      }));

      setMessage("Profile saved successfully.");
    } catch (err) {
      const detail = err.response?.data?.detail;

      setError(
        typeof detail === "string"
          ? detail
          : "Unable to save profile. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="profile-page">
      <div className="profile-header">
        <div>
          <h1>My Profile</h1>
          <p>Manage your personal information.</p>
        </div>

        <User size={35} />
      </div>

      <form className="profile-card" onSubmit={handleSubmit}>
        <h2>Personal Information</h2>

        <label>Full Name</label>
        <input
          type="text"
          name="full_name"
          value={form.full_name}
          onChange={handleChange}
          placeholder="Enter your full name"
          required
        />

        <label>Date of Birth</label>
        <input
          type="date"
          name="date_of_birth"
          value={form.date_of_birth}
          onChange={handleChange}
        />

        <label>Gender</label>
        <select
          name="gender"
          value={form.gender}
          onChange={handleChange}
        >
          <option value="">Select gender</option>
          <option value="Female">Female</option>
          <option value="Male">Male</option>
          <option value="Other">Other</option>
          <option value="Prefer not to say">
            Prefer not to say
          </option>
        </select>

        <label>Phone Number</label>
        <input
          type="tel"
          name="phone"
          value={form.phone}
          onChange={handleChange}
          placeholder="Enter phone number"
        />

        <label>Address</label>
        <textarea
          name="address"
          value={form.address}
          onChange={handleChange}
          placeholder="Enter your address"
          rows="3"
        />

        {error && <p className="profile-error">{error}</p>}
        {message && <p className="profile-success">{message}</p>}

        <button type="submit" disabled={loading}>
          <Save size={17} />
          {loading ? "Saving..." : "Save Profile"}
        </button>
      </form>
    </div>
  );
}

export default Profile;
