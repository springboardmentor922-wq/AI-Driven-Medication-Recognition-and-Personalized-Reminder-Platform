
import { useEffect, useState } from "react";
import { Pill, Plus, Search, Pencil, Trash2 } from "lucide-react";
import api from "../services/api";
import "./Medicines.css";

function Medicines() {
  const [medicines, setMedicines] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [editingId, setEditingId] = useState(null);

  const emptyForm = {
    name: "",
    dosage: "",
    medicine_type: "Tablet",
    stock: 30,
    units_per_dose: 1,
    daily_frequency: 1,
    instructions: "",
  };

  const [form, setForm] = useState(emptyForm);

  const loadMedicines = async () => {
    try {
      const response = await api.get("/medicines/");
      const data = response.data;
      const items = Array.isArray(data) ? data : data.items || [];

      // Display active medicines only
      setMedicines(items.filter(
        (medicine) => medicine.status !== "archived"
      ));
    } catch {
      setError("Unable to load medicines.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMedicines();
  }, []);

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setMessage("");

    const payload = {
      name: form.name,
      dosage: form.dosage,
      medicine_type: form.medicine_type,
      quantity: Number(form.stock),
      units_per_dose: Number(form.units_per_dose),
      frequency: Number(form.daily_frequency),
      instructions: form.instructions,
    };

    try {
      if (editingId) {
        await api.put(`/medicines/${editingId}`, payload);
        setMessage("Medicine updated successfully.");
      } else {
        await api.post("/medicines/", payload);
        setMessage("Medicine added successfully.");
      }

      setForm(emptyForm);
      setEditingId(null);
      await loadMedicines();
    } catch (err) {
      const detail = err.response?.data?.detail;
      setError(
        typeof detail === "string"
          ? detail
          : "Unable to save medicine. Please check the details."
      );
    }
  };

  const handleEdit = (medicine) => {
    setEditingId(medicine.id);
    setForm({
      name: medicine.name || "",
      dosage: medicine.dosage || "",
      medicine_type: medicine.medicine_type || "Tablet",
      stock: medicine.current_stock ?? medicine.quantity ?? 0,
      units_per_dose: medicine.units_per_dose ?? 1,
      daily_frequency: medicine.frequency ?? 1,
      instructions: medicine.instructions || "",
    });
    setMessage("");
    setError("");
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Are you sure you want to archive this medicine?")) {
      return;
    }

    setError("");
    setMessage("");

    try {
      await api.delete(`/medicines/${id}`);

      // Remove immediately from the visible list
      setMedicines((previous) =>
        previous.filter((medicine) => medicine.id !== id)
      );

      if (editingId === id) {
        setEditingId(null);
        setForm(emptyForm);
      }

      setMessage("Medicine archived successfully.");
    } catch (err) {
      const detail = err.response?.data?.detail;
      setError(
        typeof detail === "string"
          ? detail
          : "Unable to archive medicine."
      );
    }
  };

  const filteredMedicines = medicines.filter((medicine) =>
    medicine.name?.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="medicines-page">
      <header className="medicines-header">
        <div>
          <h1>Medicine Management</h1>
          <p>Add, update, search and manage your medicines.</p>
        </div>
        <Pill size={36} />
      </header>

      <div className="medicine-form-card">
        <h2>
          <Plus size={20} />
          {editingId ? "Update Medicine" : "Add New Medicine"}
        </h2>

        {error && <p className="medicine-error">{error}</p>}
        {message && <p className="medicine-success">{message}</p>}

        <form onSubmit={handleSubmit} className="medicine-form">
          <label>
            Medicine Name
            <input
              name="name"
              value={form.name}
              onChange={handleChange}
              placeholder="Enter medicine name"
              required
            />
          </label>

          <label>
            Dosage
            <input
              name="dosage"
              value={form.dosage}
              onChange={handleChange}
              placeholder="Example: 500 mg"
              required
            />
          </label>

          <label>
            Medicine Type
            <select
              name="medicine_type"
              value={form.medicine_type}
              onChange={handleChange}
            >
              <option>Tablet</option>
              <option>Capsule</option>
              <option>Syrup</option>
              <option>Injection</option>
              <option>Other</option>
            </select>
          </label>

          <label>
            Available Stock
            <input
              type="number"
              name="stock"
              min="0"
              value={form.stock}
              onChange={handleChange}
              required
            />
          </label>

          <label>
            Units Per Dose
            <input
              type="number"
              name="units_per_dose"
              min="1"
              value={form.units_per_dose}
              onChange={handleChange}
              required
            />
          </label>

          <label>
            Daily Frequency
            <input
              type="number"
              name="daily_frequency"
              min="1"
              value={form.daily_frequency}
              onChange={handleChange}
              required
            />
          </label>

          <label className="medicine-instructions">
            Instructions
            <textarea
              name="instructions"
              value={form.instructions}
              onChange={handleChange}
              placeholder="Enter instructions"
            />
          </label>

          <div className="medicine-form-actions">
            <button type="submit">
              {editingId ? "Update Medicine" : "Add Medicine"}
            </button>

            {editingId && (
              <button
                type="button"
                className="cancel-button"
                onClick={() => {
                  setEditingId(null);
                  setForm(emptyForm);
                }}
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      </div>

      <div className="medicine-list-card">
        <div className="medicine-list-header">
          <h2>My Medicines ({medicines.length})</h2>

          <div className="medicine-search">
            <Search size={18} />
            <input
              placeholder="Search medicines..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {loading ? (
          <p>Loading medicines...</p>
        ) : filteredMedicines.length === 0 ? (
          <p>No active medicines found.</p>
        ) : (
          <div className="medicine-table-wrap">
            <table className="medicine-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Dosage</th>
                  <th>Type</th>
                  <th>Stock</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {filteredMedicines.map((medicine) => (
                  <tr key={medicine.id}>
                    <td>{medicine.name}</td>
                    <td>{medicine.dosage}</td>
                    <td>{medicine.medicine_type}</td>
                    <td>
                      {medicine.current_stock ?? medicine.quantity ?? 0}
                    </td>
                    <td>
                      <button
                        className="icon-button"
                        onClick={() => handleEdit(medicine)}
                        title="Edit"
                      >
                        <Pencil size={17} />
                      </button>

                      <button
                        className="icon-button delete-button"
                        onClick={() => handleDelete(medicine.id)}
                        title="Archive"
                      >
                        <Trash2 size={17} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export default Medicines;
