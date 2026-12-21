
import { useState } from "react";

const empty = {
  name: "",
  strength: "",
  form: "Tablet",
  instructions: "",
  stock_quantity: 0,
};

export default function MedicineForm({ onCreate }) {
  const [form, setForm] = useState(empty);
  const [error, setError] = useState("");

  const update = (e) => {
    setForm({
      ...form,
      [e.target.name]: e.target.value,
    });
  };

  async function submit(e) {
    e.preventDefault();
    setError("");

    try {
      await onCreate({
        ...form,
        stock_quantity: Number(form.stock_quantity),
      });

      setForm(empty);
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
      data-tour="add-medicine"
    >
      <h3 className="section-title">
        Add a medicine
      </h3>

      <input
        className="field"
        name="name"
        placeholder="Medicine name"
        value={form.name}
        onChange={update}
        required
      />

      <div className="grid grid-cols-2 gap-3">
        <input
          className="field"
          name="strength"
          placeholder="Strength e.g. 500 mg"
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
        name="stock_quantity"
        type="number"
        min="0"
        value={form.stock_quantity}
        onChange={update}
      />

      <textarea
        className="field"
        name="instructions"
        placeholder="Notes (optional)"
        rows="2"
        value={form.instructions}
        onChange={update}
      />

      {error && (
        <p className="text-sm text-red-600">
          {error}
        </p>
      )}

      <button className="primary" type="submit">
        Save medicine
      </button>
    </form>
  );
}
