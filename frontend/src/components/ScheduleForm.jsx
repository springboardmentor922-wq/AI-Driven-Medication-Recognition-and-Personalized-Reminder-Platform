
import { useState } from "react";

export default function ScheduleForm({
  medicines,
  onCreate,
}) {
  const [medicine, setMedicine] = useState("");
  const [times, setTimes] = useState("09:00");
  const [startDate, setStartDate] = useState(
    new Date().toLocaleDateString("en-CA")
  );
  const [error, setError] = useState("");

  async function submit(e) {
    e.preventDefault();
    setError("");

    try {
      await onCreate({
        medicine: Number(medicine),
        times: times
          .split(",")
          .map((x) => x.trim())
          .filter(Boolean),
        start_date: startDate,
        is_active: true,
      });

      setTimes("09:00");
    } catch (err) {
      setError(
        JSON.stringify(
          err.response?.data || "Unable to save"
        )
      );
    }
  }

  return (
    <form
      onSubmit={submit}
      className="panel space-y-3"
      data-tour="create-schedule"
    >
      <h3 className="section-title">
        Create dosage schedule
      </h3>

      <select
        className="field"
        value={medicine}
        onChange={(e) => setMedicine(e.target.value)}
        required
      >
        <option value="">Choose medicine</option>

        {medicines.map((m) => (
          <option key={m.id} value={m.id}>
            {m.name} {m.strength}
          </option>
        ))}
      </select>

      <input
        className="field"
        value={times}
        onChange={(e) => setTimes(e.target.value)}
        placeholder="09:00,21:00"
        required
      />

      <p className="text-xs text-slate-500">
        24-hour times, comma-separated.
        Example: 08:30,20:30.
      </p>

      <label className="block text-sm">
        Start date
      </label>

      <input
        className="field"
        type="date"
        value={startDate}
        onChange={(e) => setStartDate(e.target.value)}
        required
      />

      {error && (
        <p className="text-sm text-red-600">
          {error}
        </p>
      )}

      <button
        className="primary"
        type="submit"
        disabled={!medicines.length}
      >
        Save schedule
      </button>
    </form>
  );
}
