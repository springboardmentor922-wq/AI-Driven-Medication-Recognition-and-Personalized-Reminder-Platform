import React, { useState } from "react";
import { ScanLine, X, Pill } from "lucide-react";
export const zone =
  Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";
export function Brand() {
  return (
    <strong className="logo">
      <i>
        <Pill />
      </i>
      <span>
        Pill<b>Sync</b>
        <small>✧ AI HEALTH</small>
      </span>
    </strong>
  );
}
export function Auth({ run }) {
  const [join, set] = useState(false);
  return (
    <main className="auth">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          run(join ? "signup" : "login", "POST", {
            ...Object.fromEntries(new FormData(e.currentTarget)),
            zone,
          });
        }}
      >
        <Brand />
        <h1>{join ? "Create your account" : "Welcome back"}</h1>
        <p>Manage your daily medications and reminders.</p>
        {join && (
          <label>
            Name
            <input name="name" required maxLength="80" />
          </label>
        )}
        <label>
          Email
          <input name="email" type="email" required />
        </label>
        <label>
          Password
          <input
            name="password"
            type="password"
            required
            minLength="8"
            placeholder="At least 8 characters"
          />
        </label>
        <button>{join ? "Sign up" : "Sign in"}</button>
        <button type="button" className="link" onClick={() => set(!join)}>
          {join
            ? "Already registered? Sign in"
            : "New to PillSync? Create account"}
        </button>
      </form>
    </main>
  );
}
export function Editor({ item, day, close, run }) {
  const [times, set] = useState(item.times || [""]);
  return (
    <div className="shade">
      <form
        role="dialog"
        aria-label="Medicine"
        onSubmit={(e) => {
          e.preventDefault();
          run(
            item._id ? "medicines/" + item._id : "medicines",
            item._id ? "PUT" : "POST",
            { ...Object.fromEntries(new FormData(e.currentTarget)), times },
            close,
          );
        }}
      >
        <button
          type="button"
          className="link right"
          aria-label="Close"
          onClick={close}
        >
          <X />
        </button>
        <h2>{item._id ? "Edit" : "Add"} medicine</h2>
        {item.draft && (
          <p>Verify every field against the original. AI can misread text.</p>
        )}
        {["name", "strength", "notes"].map((k, i) => (
          <label key={k}>
            {["Medicine name", "Strength", "Instructions"][i]}
            <input
              name={k}
              required={!i}
              defaultValue={item[k]}
              maxLength={[100, 80, 300][i]}
            />
          </label>
        ))}
        <div className="row">
          <label>
            Start
            <input
              name="start"
              type="date"
              required
              defaultValue={item.start || day}
            />
          </label>
          <label>
            End (optional)
            <input type="date" name="end" defaultValue={item.end} />
          </label>
        </div>
        <h3>Daily reminders</h3>
        {times.map((t, i) => (
          <div className="row" key={i}>
            <input
              aria-label="Reminder time"
              type="time"
              required
              value={t}
              onChange={(e) =>
                set(times.map((v, j) => (i === j ? e.target.value : v)))
              }
            />
            {times.length > 1 && (
              <button
                type="button"
                className="soft"
                onClick={() => set(times.filter((_, j) => i !== j))}
              >
                Remove
              </button>
            )}
          </div>
        ))}
        {times.length < 12 && (
          <button
            type="button"
            className="link"
            onClick={() => set([...times, ""])}
          >
            + Add time
          </button>
        )}
        {item.draft && (
          <label>
            <input type="checkbox" required /> I verified this entry and its
            schedule.
          </label>
        )}
        <button>Save medicine</button>
      </form>
    </div>
  );
}
export function Scanner({ edit, run, drafts, setDrafts }) {
  const [file, set] = useState();
  return (
    <section>
      <h2>Upload prescription</h2>
      <p>
        Use a synthetic or redacted sample. Never send personal or sensitive
        information. Gemini transcribes text and can make mistakes.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          run("scan", "POST", file, (a) => setDrafts(a));
        }}
      >
        <input
          type="file"
          required
          accept="image/png,image/jpeg"
          onChange={(e) => set(e.target.files[0])}
        />
        <label>
          <input type="checkbox" required /> Send this JPEG or PNG (max 4 MB) to
          Google Gemini for transcription.
        </label>
        <button>
          <ScanLine /> Scan prescription
        </button>
      </form>
      {drafts && (
        <h3>
          {drafts.length
            ? "Review each draft"
            : "No clear medicines found. Try manual entry."}
        </h3>
      )}
      {drafts?.map((d, i) => (
        <div key={i} className="line">
          <div>
            {d.name} {d.strength}
            <p>{d.notes}</p>
          </div>
          <button onClick={() => edit({ ...d, draft: true, index: i })}>
            Review
          </button>
        </div>
      ))}
    </section>
  );
}
export function Profile({ user, mailReady, run }) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const f = e.target;
        run("profile", "PUT", {
          name: f.fullname.value,
          zone: f.zone.value,
          alerts: f.alerts.checked,
        });
      }}
    >
      <h2>Profile</h2>
      <p>{user.email}</p>
      <label>
        Name
        <input required name="fullname" defaultValue={user.name} />
      </label>
      <label>
        Time zone
        <select name="zone" defaultValue={user.zone}>
          {[
            ...new Set([
              user.zone,
              "UTC",
              ...Intl.supportedValuesOf("timeZone"),
            ]),
          ].map((z) => (
            <option key={z}>{z}</option>
          ))}
        </select>
      </label>
      <label>
        <input
          type="checkbox"
          name="alerts"
          disabled={!mailReady}
          defaultChecked={user.alerts && mailReady}
        />{" "}
        Email reminders
      </label>

      {!mailReady && (
        <p>Email notification service is currently unavailable.</p>
      )}

      <button>Save changes</button>
    </form>
  );
}
