
import { useEffect, useState } from "react";
import { Users, Mail, Phone, ShieldCheck, RefreshCw } from "lucide-react";

import DashboardLayout from "../components/DashboardLayout";
import { getMyCaregivers } from "../services/profileService";

function MyCaregivers() {
  const [caregivers, setCaregivers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchCaregivers = async () => {
    try {
      setLoading(true);
      setError("");
      const data = await getMyCaregivers();
      setCaregivers(data || []);
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        "Unable to load your assigned caregivers."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCaregivers();
  }, []);

  return (
    <DashboardLayout>
      <div className="my-caregivers-page">
        <div className="my-caregivers-header">
          <h1>My Caregivers</h1>
          <p>View the caregivers currently assigned to your account.</p>
        </div>

        {loading ? (
          <p>Loading caregivers...</p>
        ) : error ? (
          <div className="caregiver-error-state">
            <p>{error}</p>
            <button onClick={fetchCaregivers}>
              <RefreshCw size={16} /> Retry
            </button>
          </div>
        ) : caregivers.length === 0 ? (
          <div className="caregiver-empty-state">
            <Users size={36} />
            <h4>No caregivers assigned yet</h4>
            <p>
              Your assigned caregivers will appear here when an administrator
              links them to your account.
            </p>
          </div>
        ) : (
          <div>
            {caregivers.map((caregiver) => (
              <div className="my-caregiver-card" key={caregiver.id}>
                <div className="my-caregiver-top">
                  <div className="my-caregiver-avatar">
                    <Users size={26} />
                  </div>

                  <div>
                    <h3>{caregiver.full_name}</h3>
                    <span className="my-caregiver-status">
                      <ShieldCheck size={14} />
                      Active Assignment
                    </span>
                  </div>
                </div>

                <div className="my-caregiver-contact">
                  <p>
                    <Mail size={17} />
                    {caregiver.email}
                  </p>
                  <p>
                    <Phone size={17} />
                    {caregiver.phone || "Phone not provided"}
                  </p>
                </div>

                <div className="my-caregiver-note">
                  <ShieldCheck size={14} />
                  Caregiver information · Read only
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}

export default MyCaregivers;
