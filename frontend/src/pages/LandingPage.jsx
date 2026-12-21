
import {
  Activity,
  Bell,
  Camera,
  ChartNoAxesCombined,
  ShieldCheck,
  Users,
  ArrowRight,
  CheckCircle2,
  Pill,
  CalendarClock,
  Package,
} from "lucide-react";

import { Link } from "react-router-dom";
import PublicNavbar from "../components/PublicNavbar";

const features = [
  {
    icon: Camera,
    title: "Prescription scanning",
    description:
      "Extract prescription text using OCR and review the detected information before saving.",
  },
  {
    icon: Bell,
    title: "Medication reminders",
    description:
      "Organize medication schedules and keep track of upcoming doses.",
  },
  {
    icon: ChartNoAxesCombined,
    title: "Adherence tracking",
    description:
      "View your recorded medication activity and adherence statistics.",
  },
  {
    icon: Package,
    title: "Medicine stock tracking",
    description:
      "Monitor available medicine quantities and estimate when a refill may be needed.",
  },
  {
    icon: Users,
    title: "Caregiver access",
    description:
      "Allow authorized caregivers to monitor assigned patient medication information.",
  },
  {
    icon: ShieldCheck,
    title: "Role-based access",
    description:
      "Keep patient and caregiver access separated through authenticated permissions.",
  },
];

const sampleDoses = [
  ["Metformin", "500 mg", "08:00 AM"],
  ["Lisinopril", "10 mg", "01:00 PM"],
  ["Atorvastatin", "20 mg", "09:00 PM"],
];

const workflow = [
  ["01", "Upload", "Upload a prescription image."],
  ["02", "Recognize", "Extract text using OCR."],
  ["03", "Review", "Check and correct extracted details."],
  ["04", "Organize", "Save confirmed information and create schedules."],
];

export default function LandingPage() {
  return (
    <div className="landing-page">
      <PublicNavbar />

      {/* VIDEO HERO */}
      <section className="hero-section">
        <video
          className="hero-background-video"
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          aria-hidden="true"
        >
          <source
            src="/b_b_is_more_good_just_.mp4"
            type="video/mp4"
          />
        </video>

        <div className="hero-video-overlay" />

        <div className="hero-container container">
          <div className="row align-items-center g-5">
            <div className="col-lg-7">
              <div className="hero-content">
                <span className="eyebrow hero-eyebrow">
                  <Activity size={15} />
                  INTELLIGENT MEDICATION MANAGEMENT
                </span>

                <h1>
                  Never miss a dose.
                  <span> Stay in control of your health.</span>
                </h1>

                <p className="hero-description">
                  PillSync helps patients organize medicines, manage dosage
                  schedules, record medication activity and keep authorized
                  caregivers informed — all in one connected platform.
                </p>

                <div className="hero-actions">
                  <Link to="/register" className="primary-cta">
                    Create free account
                    <ArrowRight size={18} />
                  </Link>

                  <Link to="/login" className="secondary-cta">
                    Sign in
                  </Link>
                </div>

                <div className="hero-trust">
                  <span>
                    <CheckCircle2 size={16} />
                    Patient-focused
                  </span>
                  <span>
                    <CheckCircle2 size={16} />
                    Role-based access
                  </span>
                  <span>
                    <CheckCircle2 size={16} />
                    Review before saving
                  </span>
                </div>
              </div>
            </div>

            <div className="col-lg-5">
              <div className="hero-preview">
                <div className="preview-top">
                  <div>
                    <span className="preview-label">
                      YOUR HEALTH, ORGANIZED
                    </span>
                    <h3>Medication summary</h3>
                  </div>

                  <span className="preview-icon">
                    <Activity size={21} />
                  </span>
                </div>

                <div className="preview-stats">
                  <div className="preview-stat">
                    <span>Medicines</span>
                    <strong>03</strong>
                    <small>Illustrative preview</small>
                  </div>

                  <div className="preview-stat">
                    <span>Schedules</span>
                    <strong>04</strong>
                    <small>Illustrative preview</small>
                  </div>
                </div>

                <div className="preview-dose-heading">
                  <h4>Example medication schedule</h4>
                  <span>Sample data</span>
                </div>

                {sampleDoses.map((item) => (
                  <div className="preview-dose" key={item[0]}>
                    <span className="dose-icon">
                      <Pill size={18} />
                    </span>

                    <div className="dose-details">
                      <strong>{item[0]}</strong>
                      <small>{item[1]}</small>
                    </div>

                    <span className="dose-time">{item[2]}</span>
                  </div>
                ))}

                <div className="preview-footer">
                  <CalendarClock size={17} />
                  Your medication schedule, organized in one place.
                </div>

                <span className="preview-disclaimer">
                  Illustrative interface preview
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="hero-bottom-label">
          <span />
          SMARTER MEDICATION ORGANIZATION
          <span />
        </div>
      </section>

      {/* FEATURES */}
      <section className="features-section" id="features">
        <div className="section-heading">
          <span className="eyebrow">PILLSYNC FEATURES</span>

          <h2>
            Everything you need to
            <span> manage medications</span>
          </h2>

          <p>
            A connected platform for medication organization, reminders,
            inventory management and caregiver coordination.
          </p>
        </div>

        <div className="feature-grid container">
          <div className="row g-4">
            {features.map((feature) => {
              const Icon = feature.icon;

              return (
                <div className="col-md-6 col-lg-4" key={feature.title}>
                  <article className="feature-card">
                    <span className="feature-icon">
                      <Icon size={23} />
                    </span>

                    <h3>{feature.title}</h3>
                    <p>{feature.description}</p>

                    <span className="feature-card-line" />
                  </article>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* WORKFLOW */}
      <section className="workflow-section" id="how-it-works">
        <div className="section-heading">
          <span className="eyebrow">SIMPLE WORKFLOW</span>

          <h2>
            From prescription to
            <span> organized schedule</span>
          </h2>

          <p>
            A guided workflow that keeps patients in control of their
            medication information.
          </p>
        </div>

        <div className="workflow-grid container">
          <div className="row g-4">
            {workflow.map((step) => (
              <div className="col-sm-6 col-lg-3" key={step[0]}>
                <div className="workflow-card">
                  <span className="workflow-number">{step[0]}</span>
                  <h3>{step[1]}</h3>
                  <p>{step[2]}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CLOSING CTA */}
      <section className="closing-section container">
        <div className="closing-content">
          <span className="eyebrow">GET STARTED WITH PILLSYNC</span>

          <h2>
            Take a more organized approach to medication management.
          </h2>

          <p>
            Create your PillSync account and bring your medication
            information into one organized space.
          </p>
        </div>

        <Link to="/register" className="primary-cta closing-cta">
          Get started
          <ArrowRight size={18} />
        </Link>
      </section>

      {/* FOOTER */}
      <footer className="site-footer">
        <Link to="/" className="brand">
          <span className="brand-icon">
            <Activity size={20} />
          </span>
          PillSync
        </Link>

        <p>
          PillSync supports medication organization and does not replace
          professional medical advice.
        </p>

        <span>© 2026 PillSync</span>
      </footer>
    </div>
  );
}
