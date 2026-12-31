import React, { useState, useEffect } from "react";

import Home from "./Home";

import { createRoot } from "react-dom/client";
import {
  LayoutGrid,
  ScanLine,
  Pill,
  Bell,
  History,
  UserRound,
  LogOut,
  Clock,
  CircleCheck,
  Sparkles,
  Plus,
} from "lucide-react";
import { Brand, Auth, Editor, Scanner, Profile } from "./forms";
import "./style.css";
const pages = [
  "Dashboard",
  "Upload Prescription",
  "Medications",
  "Reminders",
  "Medication History",
  "Profile",
];
const icons = [LayoutGrid, ScanLine, Pill, Bell, History, UserRound];
const base =
  import.meta.env.VITE_API_URL ||
  (import.meta.env.DEV ? "http://localhost:5050/api" : "/api");
// Cookies stay HTTP-only. File requests stream raw image bytes.
async function api(path, method = "GET", data) {
  const file = data instanceof File;
  const r = await fetch(base + "/" + path, {
    method,
    credentials: "include",
    headers: data && !file ? { "Content-Type": "application/json" } : {},
    body: file ? data : JSON.stringify(data),
  });
  const result = await r.json();
  if (!r.ok) throw Object.assign(Error(result.error), { status: r.status });
  return result;
}
const clock = (t) =>
  (+t.slice(0, 2) % 12 || 12) +
  t.slice(2) +
  (+t.slice(0, 2) < 12 ? " AM" : " PM");
function App() {
  const [authPage, setAuthPage] = useState("home");

  // Wait until the existing session has been checked
  const [checkingSession, setCheckingSession] = useState(true);

  const [state, set] = useState(null),
    [page, go] = useState(0),
    [item, edit] = useState(null),
    [busy, wait] = useState(false),
    [msg, say] = useState(""),
    [date, pick] = useState(""),
    [logs, show] = useState([]),
    [drafts, setDrafts] = useState(null);
  function reset() {
    set(null);
    go(0);
    edit(null);
    setDrafts(null);
    pick("");
    show([]);
    // Return to landing page after logout
    setAuthPage("home");
  }
  async function refresh() {
    try {
      set(await api("home"));
    } catch (e) {
      if (e.status === 401) reset();
      else say(e.message);
    }
  }

  useEffect(() => {
    async function checkSession() {
      try {
        await refresh();
      } finally {
        setCheckingSession(false);
      }
    }

    checkSession();
  }, []);

  useEffect(() => {
    if (state) {
      const id = setInterval(refresh, 30000);
      return () => clearInterval(id);
    }
  }, [!!state]);
  const selected = date || state?.day;
  useEffect(() => {
    let live = true;
    if (page === 4) {
      show([]);
      api("history?day=" + selected)
        .then((r) => {
          if (live) show(r);
        })
        .catch((e) => say(e.message));
    }
    return () => {
      live = false;
    };
  }, [page, selected, state]);
  async function run(path, method, data, done) {
    if (busy) return;
    wait(true);
    say("");
    try {
      const r = await api(path, method, data);
      if (path === "logout") {
        reset();
        return;
      }
      done?.(r);
      if (path !== "scan") await refresh();
      if (path === "profile") say("Profile saved");
    } catch (e) {
      say(e.message);
    } finally {
      wait(false);
    }
  }
  const feedback = (
    <>
      {busy && <div className="busy">Working…</div>}
      {msg && (
        <button className="toast" role="alert" onClick={() => say("")}>
          {msg} ×
        </button>
      )}
    </>
  );

  // Wait for authentication verification
  if (checkingSession) {
    return (
      <div
        style={{
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
          background: "#f8fafc",
          color: "#2563eb",
          fontSize: "22px",
          fontWeight: "600",
        }}
      >
        Loading PillSync...
      </div>
    );
  }

  // Display public pages for unauthenticated users
  if (!state) {
    // Display landing page
    if (authPage === "home") {
      return (
        <>
          <Home
            onLogin={() => setAuthPage("login")}
            onSignup={() => setAuthPage("signup")}
          />

          {feedback}
        </>
      );
    }

    // Display login or signup
    return (
      <>
        <Auth
          key={authPage}
          run={run}
          initialMode={authPage}
          onBack={() => setAuthPage("home")}
        />

        {feedback}
      </>
    );
  }

  // Your existing dashboard code continues below

  const { user, meds, doses, day, now, mailReady } = state;
  const active = meds.filter((m) => m.start <= day && (!m.end || m.end >= day));
  const due = doses.filter((d) => !d.taken && d.due <= now).length;
  const titles = ["Active Medicines", "Today’s Reminders", "Completed Today"];
  const schedule = (rows, history = false) => (
    <section>
      <div className="line">
        <h2>{history ? "Dose log" : "Today’s Dose Schedule"}</h2>
        {!page && (
          <button className="link" onClick={() => go(3)}>
            Manage →
          </button>
        )}
      </div>
      <p>{history ? selected : day + " • " + user.zone}</p>
      {!rows.length && (
        <p className="empty">No doses scheduled for this day.</p>
      )}
      {rows.map((d) => (
        <article key={d._id}>
          <i className={d.taken ? "mint" : ""}>
            <Clock />
          </i>
          <div className="grow">
            <strong>
              {d.name} {d.strength}
            </strong>
            <small>
              {clock(d.time)} {d.notes && " • " + d.notes}
            </small>
          </div>
          {history ? (
            <b>{d.taken ? "Taken" : d.due <= now ? "Unlogged" : "Upcoming"}</b>
          ) : (
            <button
              title={d.taken ? "Undo taken" : "Record dose"}
              className={d.taken ? "mint" : "soft"}
              onClick={() =>
                run("doses/" + d._id, "PATCH", { taken: !d.taken })
              }
            >
              {d.taken ? "Taken ✓ · Undo" : "Mark Taken"}
            </button>
          )}
        </article>
      ))}
    </section>
  );
  const list = (rows, manage = false) => (
    <section>
      <div className="line">
        <h2>{manage ? "All Medicines" : "Active Medicines"}</h2>
        {!manage && (
          <button className="link" onClick={() => go(2)}>
            View all
          </button>
        )}
      </div>
      {!rows.length && (
        <p className="empty">
          No medicines here yet. Use + Add Medicine to start.
        </p>
      )}
      {rows.map((m) => (
        <article key={m._id}>
          <div className="grow">
            <strong>
              {m.name} <b>{m.strength}</b>
            </strong>
            <small>
              {m.times.map(clock).join(", ")} •{" "}
              {m.notes || m.times.length + "× daily"}
            </small>
            {manage && (
              <small>
                {m.start} → {m.end || "Ongoing"}
              </small>
            )}
          </div>
          {manage && (
            <>
              <button className="soft" onClick={() => edit(m)}>
                Edit
              </button>
              <button
                className="link"
                onClick={() =>
                  confirm(
                    "Archive this medicine and cancel remaining reminders?",
                  ) && run("medicines/" + m._id, "DELETE")
                }
              >
                Archive
              </button>
            </>
          )}
        </article>
      ))}
    </section>
  );
  return (
    <>
      <aside>
        <Brand />
        <small>MENU</small>
        {pages.map((title, n) => {
          const Icon = icons[n];
          return (
            <button
              key={title}
              className={page === n ? "" : "link"}
              onClick={() => go(n)}
            >
              <Icon />
              {title}
            </button>
          );
        })}
        <button className="link" onClick={() => run("logout", "POST")}>
          <LogOut />
          Sign out
        </button>
      </aside>
      <main>
        <header>
          <div className="grow">
            <h1>{page ? pages[page] : "Dashboard Overview"}</h1>
            <p>Track your active medications and daily reminders</p>
          </div>
          <button className="soft" onClick={() => go(1)}>
            <ScanLine /> Scan Rx
          </button>
          <button onClick={() => edit({})}>
            <Plus /> Add Medicine
          </button>
          <button
            className="soft"
            aria-label="Due reminders"
            onClick={() => go(3)}
          >
            <Bell />
            {due}
          </button>
        </header>
        <div className="body">
          {page === 0 && (
            <>
              <div className="stats">
                {titles.map((title, i) => {
                  const Icon = [Pill, Bell, CircleCheck][i];
                  return (
                    <section key={title}>
                      <i className={["", "gold", "mint"][i]}>
                        <Icon />
                      </i>
                      <p>{title}</p>
                      <h1>
                        {
                          [
                            active.length,
                            doses.length,
                            doses.filter((d) => d.taken).length +
                              " / " +
                              doses.length,
                          ][i]
                        }
                      </h1>
                      <small>
                        {
                          [
                            "Currently scheduled",
                            user.alerts && mailReady
                              ? "Email alerts active"
                              : "In-app alerts",
                            "Doses logged",
                          ][i]
                        }
                      </small>
                    </section>
                  );
                })}
                <section className="ai">
                  <Sparkles className="right" />
                  AI Assistant<h3>Have a new prescription?</h3>
                  <button className="soft" onClick={() => go(1)}>
                    <ScanLine /> Scan Now
                  </button>
                </section>
              </div>
              <div className="grid">
                {schedule(doses)}
                {list(active)}
              </div>
            </>
          )}
          {page === 1 && <Scanner {...{ run, edit, drafts, setDrafts }} />}
          {page === 2 && list(meds, true)}
          {page === 3 && (
            <>
              <p>
                {due} due • Edit reminder times under Medications and email
                settings under Profile.
              </p>
              {schedule(doses)}
            </>
          )}
          {page === 4 && (
            <>
              <input
                aria-label="History date"
                type="date"
                max={day}
                value={selected}
                onChange={(e) => pick(e.target.value)}
              />
              {schedule(logs, true)}
            </>
          )}
          {page === 5 && <Profile {...{ user, mailReady, run }} />}
        </div>
      </main>
      {item && (
        <Editor
          {...{ day, item, run }}
          close={(r) => {
            if (item.draft && r?._id)
              setDrafts(drafts.filter((_, i) => i !== item.index));
            edit(null);
          }}
        />
      )}
      {feedback}
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
