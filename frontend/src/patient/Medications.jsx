import { useEffect, useState } from "react";
import {
  Plus,
  Pencil,
  Trash2,
  X,
  Pill
} from "lucide-react";

import api from "../api/client";
import ModuleHeader from "../components/ModuleHeader";

const empty = {
  name: "",
  strength: "",
  form: "Tablet",
  instructions: "",
  stock_quantity: 0
};

export default function Medications() {
  const [medicines, setMedicines] = useState([]);
  const [form, setForm] = useState(empty);
  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  async function load() {
    try {
      setError("");
      const response = await api.get("/medicines/");
      setMedicines(response.data);
    } catch (err) {
      setError(err.response?.data?.detail || "Unable to load medicines.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  function update(e) {
    setForm({ ...form, [e.target.name]: e.target.value });
  }

  function startEdit(medicine) {
    setEditingId(medicine.id);
    setForm({
      name: medicine.name,
      strength: medicine.strength || "",
      form: medicine.form || "Tablet",
      instructions: medicine.instructions || "",
      stock_quantity: medicine.stock_quantity
    });
    setShowForm(true);
  }

  function reset() {
    setForm(empty);
    setEditingId(null);
    setShowForm(false);
    setError("");
  }

  async function submit(e) {
    e.preventDefault();
    setError("");

    const payload = {
      ...form,
      stock_quantity: Number(form.stock_quantity)
    };

    try {
      if (editingId) {
        await api.patch(`/medicines/${editingId}/`, payload);
      } else {
        await api.post("/medicines/", payload);
      }

      reset();
      await load();
    } catch (err) {
      setError(JSON.stringify(err.response?.data || "Unable to save medicine."));
    }
  }

  async function remove(id) {
    if (!window.confirm("Delete this medicine and its associated schedules?")) {
      return;
    }

    try {
      await api.delete(`/medicines/${id}/`);
      await load();
    } catch (err) {
      setError(err.response?.data?.detail || "Unable to delete medicine.");
    }
  }

  if (loading) {
    return <div className="loading-state">Loading medicines...</div>;
  }

  return (
    <section className="dashboard-content">

      <ModuleHeader
        badge="MEDICATION MANAGEMENT"
        title="My Medications"
        description="Add, update and manage your medicine inventory."
        icon={Pill}
        actions={
          <button
            type="button"
            className="primary"
            onClick={() => {
              reset();
              setShowForm(true);
            }}
          >
            <Plus size={17} />
            Add medicine
          </button>
        }
      />

      {error && <div className="dashboard-error">{error}</div>}

      {showForm && (
        <form onSubmit={submit} className="dashboard-panel space-y-3">
          <div className="flex justify-between items-center">
            <h2>{editingId ? "Edit medicine" : "Add a medicine"}</h2>
            <button type="button" onClick={reset}>
              <X />
            </button>
          </div>

          <input
            className="field"
            name="name"
            placeholder="Medicine name"
            value={form.name}
            onChange={update}
            required
          />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <input
              className="field"
              name="strength"
              placeholder="Strength, e.g. 500 mg"
              value={form.strength}
              onChange={update}
            />

            <select
              className="field"
              name="form"
              value={form.form}
              onChange={update}
            >
              <option>Tablet</option>
              <option>Capsule</option>
              <option>Syrup</option>
              <option>Other</option>
            </select>
          </div>

          <input
            className="field"
            type="number"
            min="0"
            name="stock_quantity"
            placeholder="Stock quantity"
            value={form.stock_quantity}
            onChange={update}
            required
          />

          <textarea
            className="field"
            name="instructions"
            placeholder="Notes or instructions"
            value={form.instructions}
            onChange={update}
            rows="3"
          />

          <div className="flex gap-2">
            <button className="primary" type="submit">
              Save medicine
            </button>

            <button
              className="refresh-button"
              type="button"
              onClick={reset}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="dashboard-panel">
        <h2>Medicine inventory ({medicines.length})</h2>

        {medicines.length === 0 ? (
          <p className="muted-text">
            No medicines found. Add your first medicine.
          </p>
        ) : (
          <div className="space-y-3">
            {medicines.map((m) => (
              <div
                key={m.id}
                className="inventory-row flex-wrap gap-3"
              >
                <div>
                  <strong>{m.name}</strong>
                  <p>
                    {m.strength || "Strength not specified"} · {m.form}
                  </p>
                  <p>{m.stock_quantity} units available</p>

                  {m.instructions && <p>{m.instructions}</p>}
                </div>

                <div className="flex gap-2">
                  <button
                    className="small-button"
                    onClick={() => startEdit(m)}
                  >
                    <Pencil size={15} />
                    Edit
                  </button>

                  <button
                    className="small-button secondary"
                    onClick={() => remove(m.id)}
                  >
                    <Trash2 size={15} />
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

    </section>
  );
}
