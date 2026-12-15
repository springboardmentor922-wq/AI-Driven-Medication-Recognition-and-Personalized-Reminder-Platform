import { useEffect, useState } from "react";
import { LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer, BarChart, Bar, PieChart, Pie, Cell } from "recharts";

const API = import.meta.env.VITE_API_URL || "http://localhost:8000";
const token = () => { try { return JSON.parse(localStorage.getItem("token")); } catch { return null; } };
async function get(path) {
  const r = await fetch(API + path, { headers: { Authorization: `Bearer ${token()}` } });
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}

export default function AnalyticsPanel() {
  const [period, setPeriod] = useState("weekly");
  const [sum, setSum] = useState(null), [miss, setMiss] = useState(null), [trend, setTrend] = useState(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    setErr("");
    const days = period === "weekly" ? 7 : 30;
    Promise.all([
      get(`/analytics/summary?period=${period}`),
      get(`/analytics/missed-analysis?period=${period}`),
      get(`/analytics/trends?days=${days}`),
    ]).then(([s, m, t]) => { setSum(s); setMiss(m); setTrend(t); })
      .catch((e) => setErr(e.message === "401"
        ? "Session expired or demo login. Logout and login again with a real backend account."
        : "Could not load analytics. Is the backend running?"));
  }, [period]);

  if (err) return <section className="card"><h3>📊 Adherence Analytics</h3><p className="empty">{err}</p></section>;
  if (!sum) return <section className="card"><p className="empty">Loading analytics…</p></section>;

  const pie = [
    { name: "Taken", value: sum.taken, c: "#2f9e44" },
    { name: "Missed", value: sum.missed, c: "#f59f00" },
    { name: "Pending", value: sum.pending, c: "#339af0" },
  ];
  const trendColor = { improving: "#2f9e44", declining: "#e03131", stable: "#6741d9" }[trend.trend] || "#868e96";

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <section className="card">
        <div className="card-h">
          <h3>📊 Adherence Analytics</h3>
          <span className="btns">
            {["weekly", "monthly"].map((p) => (
              <button key={p} className={`btn sm ${period === p ? "primary" : "ghost"}`} onClick={() => setPeriod(p)}>
                {p === "weekly" ? "Weekly" : "Monthly"}
              </button>
            ))}
          </span>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 12 }}>
          <div><small>Adherence</small><h2>{sum.adherence_pct ?? "—"}{sum.adherence_pct != null && "%"}</h2></div>
          <div><small>Taken</small><h2>{sum.taken}</h2></div>
          <div><small>Missed</small><h2>{sum.missed}</h2></div>
          <div><small>Trend</small><h2 style={{ color: trendColor, textTransform: "capitalize" }}>{trend.trend}</h2></div>
        </div>
      </section>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(280px,1fr))", gap: 16 }}>
        <section className="card">
          <h3>Dose status</h3>
          <div style={{ height: 220 }}>
            <ResponsiveContainer>
              <PieChart>
                <Pie data={pie} dataKey="value" nameKey="name" innerRadius={50} outerRadius={80} label>
                  {pie.map((p) => <Cell key={p.name} fill={p.c} />)}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="card">
          <h3>Missed doses by time of day</h3>
          <div style={{ height: 220 }}>
            <ResponsiveContainer>
              <BarChart data={miss.by_time_slot}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="slot" />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="missed" fill="#6741d9" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="sub left">💡 {miss.insight}</p>
        </section>
      </div>

      <section className="card">
        <h3>Daily adherence trend</h3>
        <div style={{ height: 260 }}>
          <ResponsiveContainer>
            <LineChart data={trend.series}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="date" tickFormatter={(d) => d.slice(5)} />
              <YAxis domain={[0, 100]} unit="%" />
              <Tooltip />
              <Line type="monotone" dataKey="adherence_pct" stroke="#6741d9" strokeWidth={3} connectNulls dot />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
}