import {
  Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";

export default function AdherenceChart({ data }) {
  return <ResponsiveContainer width="100%" height="100%">
    <BarChart data={data} margin={{ top: 8, right: 2, left: -22, bottom: 0 }} barCategoryGap="32%">
      <CartesianGrid vertical={false} stroke="#eef2f7" strokeDasharray="4 5" />
      <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: "#8794a8", fontSize: 11 }} dy={9} />
      <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: "#9aa6b5", fontSize: 10 }} />
      <Tooltip
        cursor={{ fill: "#f4f7fc" }}
        contentStyle={{ border: "1px solid #e8edf5", borderRadius: 12, boxShadow: "0 8px 26px #1f38541a", fontSize: 12 }}
        formatter={(value, name) => [value, name === "taken" ? "Taken" : "Scheduled"]}
      />
      <Bar dataKey="scheduled" fill="#edf1f7" radius={[6, 6, 2, 2]} />
      <Bar dataKey="taken" fill="#5b84df" radius={[6, 6, 2, 2]} />
    </BarChart>
  </ResponsiveContainer>;
}
