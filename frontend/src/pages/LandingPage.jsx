import { Link } from "react-router-dom";
import {
  Activity,
  Bell,
  CalendarDays,
  CheckCircle2,
  PackageCheck,
  Pill,
  ShieldCheck,
  Users,
} from "lucide-react";
import { Brand } from "../components/UI.jsx";

const benefits = [
  { icon: Pill, title: "Add your medicines", text: "Save medicine details, dosage instructions, timing, and stock in one place." },
  { icon: CalendarDays, title: "Follow your schedule", text: "See when doses are planned and record them as taken, missed, or snoozed." },
  { icon: Activity, title: "Review your progress", text: "Look back at dose history and daily, weekly, or monthly adherence summaries." },
  { icon: Users, title: "Stay connected to care", text: "Assigned caregivers can review patient schedules and refill alerts." },
];

export default function LandingPage() {
  return <div className="landing-page">
    <header className="landing-header">
      <Link to="/" aria-label="PillSync home"><Brand /></Link>
      <nav>
        <Link to="/login" className="text-link">Log in</Link>
        <Link to="/register" className="button button-primary">Create account <span>→</span></Link>
      </nav>
    </header>
    <main>
      <section className="hero">
        <div className="hero-copy">
          <span className="pill-label"><span className="pulse-dot" /> MEDICATION CARE FOR PATIENTS & CAREGIVERS</span>
          <h1>Medicine care,<br /><span>made simple.</span></h1>
          <p>Add the medicines you take, set times from your prescription, and record each dose. Caregivers can follow the patients assigned to them.</p>
          <div className="hero-actions">
            <Link className="button button-primary button-large" to="/register">Create an account <span>→</span></Link>
            <Link className="button button-quiet button-large" to="/login">Log in</Link>
          </div>
          <div className="hero-trust-row">
            <span><CheckCircle2 size={15} /> Track doses and refills</span>
            <span><ShieldCheck size={15} /> Caregiver access by assignment</span>
          </div>
        </div>

        <div className="hero-art" role="group" aria-label="PillSync medication features">
          <div className="care-preview-card">
            <div className="preview-heading">
              <div>
                <span>YOUR MEDICATION PLAN</span>
                <strong>Medication plan</strong>
              </div>
              <span className="preview-sample"><i /> READY</span>
            </div>
            <div className="preview-stat-grid">
              <div className="preview-stat">
                <span className="preview-stat-icon blue"><CalendarDays size={17} /></span>
                <small>Daily schedule</small>
                <strong>Dose times</strong>
              </div>
              <div className="preview-stat">
                <span className="preview-stat-icon teal"><CheckCircle2 size={17} /></span>
                <small>Dose records</small>
                <strong>Taken · missed</strong>
              </div>
            </div>
            <div className="preview-schedule">
              <div className="preview-schedule-title">
                <strong>What you can manage</strong>
                <span>In your account</span>
              </div>
              <div className="preview-dose">
                <span className="preview-dose-icon morning"><Pill size={16} /></span>
                <span className="preview-dose-copy">
                  <strong>Medication details</strong>
                  <small>Dosage, instructions, and stock</small>
                </span>
                <span className="preview-upcoming">MEDICINES</span>
              </div>
              <div className="preview-dose">
                <span className="preview-dose-icon evening"><Bell size={16} /></span>
                <span className="preview-dose-copy">
                  <strong>Refill reminders</strong>
                  <small>Based on your stock level</small>
                </span>
                <span className="preview-upcoming">STOCK</span>
              </div>
            </div>
            <p className="preview-disclaimer"><PackageCheck size={13} /> Illustration only. Sign in to see your own information.</p>
          </div>
        </div>
      </section>

      <section className="benefits">
        <div className="section-heading">
          <span className="eyebrow">HOW PILLSYNC HELPS</span>
          <h2>Your medication routine, organized.</h2>
          <p>Simple tools to manage medicines, record doses, and support care.</p>
        </div>
        <div className="benefit-grid">
          {benefits.map(({ icon: Icon, ...item }) => (
            <article className="benefit-card" key={item.title}>
              <span className="benefit-icon"><Icon size={19} strokeWidth={1.8} /></span>
              <h3>{item.title}</h3>
              <p>{item.text}</p>
            </article>
          ))}
        </div>
      </section>
    </main>
    <footer className="landing-footer">
      <Brand />
      <span>PillSync · Medication schedules and dose tracking</span>
    </footer>
  </div>;
}
