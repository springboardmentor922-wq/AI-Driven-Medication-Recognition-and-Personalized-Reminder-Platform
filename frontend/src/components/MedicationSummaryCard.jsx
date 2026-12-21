
import { useEffect, useState } from "react";
import { Activity, Pill, CalendarClock, LoaderCircle } from "lucide-react";

const API_BASE =
  import.meta.env.VITE_API_URL || "http://127.0.0.1:8000/api";

function getList(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.results)) return data.results;
  return [];
}

function formatTime(value) {
  if (!value) return "";

  const [hours, minutes] = String(value).split(":");
  const date = new Date();
  date.setHours(Number(hours), Number(minutes), 0, 0);

  return date.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

export default function MedicationSummaryCard() {
  const [medicines, setMedicines] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function fetchMedicationSummary() {
      try {
        const token = localStorage.getItem("access");

        if (!token) {
          throw new Error("Please log in to view your medication summary.");
        }

        const headers = {
          Authorization: `Bearer ${token}`,
        };

        const [medicineResponse, scheduleResponse] = await Promise.all([
          fetch(`${API_BASE}/medicines/`, { headers }),
          fetch(`${API_BASE}/schedules/`, { headers }),
        ]);

        if (!medicineResponse.ok || !scheduleResponse.ok) {
          throw new Error("Unable to load your medication information.");
        }

        const [medicineData, scheduleData] = await Promise.all([
          medicineResponse.json(),
          scheduleResponse.json(),
        ]);

        if (cancelled) return;

        setMedicines(getList(medicineData));
        setSchedules(getList(scheduleData));
      } catch (err) {
        if (!cancelled) setError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    fetchMedicationSummary();

    return () => {
      cancelled = true;
    };
  }, []);

  const activeMedicines = medicines.filter(
    (medicine) => medicine.is_active !== false
  );

  const activeSchedules = schedules.filter(
    (schedule) => schedule.is_active !== false
  );

  const medicineMap = new Map(
    medicines.map((medicine) => [String(medicine.id), medicine])
  );

  const scheduleRows = activeSchedules.flatMap((schedule) => {
    const medicineId =
      typeof schedule.medicine === "object"
        ? schedule.medicine?.id
        : schedule.medicine;

    const medicine =
      (typeof schedule.medicine === "object"
        ? schedule.medicine
        : null) || medicineMap.get(String(medicineId));

    if (!medicine) return [];

    const times = Array.isArray(schedule.times)
      ? schedule.times
      : [];

    return times.map((time) => ({
      id: `${schedule.id}-${time}`,
      name: medicine.name,
      strength: medicine.strength,
      time,
    }));
  });

  scheduleRows.sort((a, b) => a.time.localeCompare(b.time));

  return (
    <div className="medication-summary-card">
      <div className="medication-summary-header">
        <div>
          <span className="medication-summary-eyebrow">
            PillSync overview
          </span>
          <h2>Medication summary</h2>
        </div>

        <div className="medication-summary-icon">
          <Activity size={25} />
        </div>
      </div>

      {loading ? (
        <div className="medication-summary-loading">
          <LoaderCircle className="medication-summary-spin" />
          Loading your medication information...
        </div>
      ) : error ? (
        <p className="medication-summary-error">{error}</p>
      ) : (
        <>
          <div className="medication-summary-stats">
            <div>
              <span>Medicines</span>
              <strong>{String(activeMedicines.length).padStart(2, "0")}</strong>
              <small>Your active medicines</small>
            </div>

            <div>
              <span>Schedules</span>
              <strong>{String(activeSchedules.length).padStart(2, "0")}</strong>
              <small>Your active schedules</small>
            </div>
          </div>

          <div className="medication-summary-list-header">
            <h3>Your medication schedule</h3>
            <span>Live data</span>
          </div>

          {scheduleRows.length > 0 ? (
            <div className="medication-summary-list">
              {scheduleRows.slice(0, 5).map((item) => (
                <div className="medication-summary-row" key={item.id}>
                  <div className="medication-summary-pill">
                    <Pill size={21} />
                  </div>

                  <div className="medication-summary-details">
                    <strong>{item.name}</strong>
                    <span>{item.strength || "Strength not specified"}</span>
                  </div>

                  <time>{formatTime(item.time)}</time>
                </div>
              ))}
            </div>
          ) : (
            <div className="medication-summary-empty">
              <CalendarClock size={25} />
              <p>No medication schedules added yet.</p>
              <small>Create a schedule in your Reminders section.</small>
            </div>
          )}

          <div className="medication-summary-footer">
            <CalendarClock size={18} />
            Your medication schedule, organized in one place.
          </div>
        </>
      )}
    </div>
  );
}
