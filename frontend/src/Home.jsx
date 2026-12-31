import React from "react";

import {
  Pill,
  ScanLine,
  BellRing,
  CalendarCheck,
  ArrowRight,
  CheckCircle2,
  Clock3,
  Sparkles,
  HeartPulse,
  History,
  ShieldCheck,
  Smartphone,
  Upload,
  ClipboardCheck,
} from "lucide-react";

import "./home.css";

// Application features
const features = [
  {
    icon: ScanLine,
    title: "AI Prescription Scanner",
    description:
      "Upload a prescription and extract medication information using Gemini AI.",
  },
  {
    icon: BellRing,
    title: "Personalized Reminders",
    description:
      "Create personalized medication schedules and receive email reminders.",
  },
  {
    icon: Pill,
    title: "Medication Management",
    description:
      "Add, update and manage your medications from one convenient dashboard.",
  },
  {
    icon: History,
    title: "Medication History",
    description:
      "Review previous medication schedules and completed doses.",
  },
  {
    icon: CalendarCheck,
    title: "Daily Dose Tracking",
    description:
      "Track scheduled medications and mark completed doses throughout the day.",
  },
  {
    icon: Smartphone,
    title: "Access Anywhere",
    description:
      "Manage your medication schedule from your phone, tablet or computer.",
  },
];

// Demonstration data for landing page
const medicines = [
  {
    name: "DemoMed Alpha",
    strength: "10 mg",
    time: "08:00 AM",
    taken: true,
  },
  {
    name: "DemoMed Beta",
    strength: "25 mg",
    time: "02:00 PM",
    taken: false,
  },
  {
    name: "DemoMed Gamma",
    strength: "5 mg",
    time: "08:00 PM",
    taken: false,
  },
];

// How it works section
const steps = [
  {
    number: "01",
    icon: Upload,
    title: "Upload Prescription",
    description:
      "Upload a prescription image or add your medicines manually.",
  },
  {
    number: "02",
    icon: ClipboardCheck,
    title: "Review & Schedule",
    description:
      "Verify extracted information and choose your reminder times.",
  },
  {
    number: "03",
    icon: BellRing,
    title: "Receive Reminders",
    description:
      "Receive reminders and keep track of your daily medication routine.",
  },
];

export default function Home({ onLogin, onSignup }) {
  return (
    <div className="home-page">

      {/* Navigation Bar */}

      <nav className="home-navbar">

        <div className="home-container home-nav-content">

          <div className="home-logo">
            <div className="home-logo-icon">
              <Pill size={25} />
            </div>

            <span>
              Pill<span>Sync</span>
            </span>
          </div>

          <div className="home-nav-links">
            <a href="#home">Home</a>
            <a href="#features">Features</a>
            <a href="#how-it-works">How It Works</a>
          </div>

          <div className="home-nav-buttons">

            <button
              className="home-login-btn"
              onClick={onLogin}
            >
              Login
            </button>

            <button
              className="home-primary-btn"
              onClick={onSignup}
            >
              Get Started
              <ArrowRight size={17} />
            </button>

          </div>

        </div>

      </nav>

      {/* Hero Section */}

      <div className="home-hero" id="home">

        <div className="home-container home-hero-content">

          <div className="home-hero-left">

            <div className="home-badge">
              <Sparkles size={17} />
              AI-Powered Medication Assistant
            </div>

            <h1>
              Your medications,
              <br />
              <span>perfectly organized.</span>
            </h1>

            <p>
              Simplify your daily medication routine with
              AI-powered prescription recognition,
              personalized reminders and easy dose tracking.
            </p>

            <div className="home-hero-buttons">

              <button
                className="home-primary-btn home-large-btn"
                onClick={onSignup}
              >
                Get Started Free
                <ArrowRight size={19} />
              </button>

              <a
                href="#how-it-works"
                className="home-secondary-btn"
              >
                How It Works
              </a>

            </div>

            <div className="home-benefits">

              <span>
                <CheckCircle2 />
                Easy to use
              </span>

              <span>
                <CheckCircle2 />
                Personalized schedules
              </span>

            </div>

          </div>

          {/* Dashboard Preview */}

          <div className="home-preview-wrapper">

            <div className="home-preview">

              <div className="home-preview-header">

                <div>
                  <h3>Today's Schedule</h3>
                  <p>Example medication overview</p>
                </div>

                <div className="home-preview-icon">
                  <HeartPulse />
                </div>

              </div>

              <div className="home-progress-card">

                <div className="home-progress-heading">
                  <span>Daily Progress</span>
                  <strong>1 / 3 completed</strong>
                </div>

                <div className="home-progress-bar">
                  <div></div>
                </div>

              </div>

              {medicines.map((medicine) => (

                <div
                  className="home-medicine"
                  key={medicine.name}
                >

                  <div
                    className={
                      medicine.taken
                        ? "home-med-icon completed"
                        : "home-med-icon"
                    }
                  >
                    <Pill />
                  </div>

                  <div className="home-med-info">

                    <h4>{medicine.name}</h4>

                    <p>
                      {medicine.strength} • {medicine.time}
                    </p>

                  </div>

                  {medicine.taken ? (

                    <span className="home-taken">
                      <CheckCircle2 size={15} />
                      Taken
                    </span>

                  ) : (

                    <span className="home-pending">
                      <Clock3 size={15} />
                      Upcoming
                    </span>

                  )}

                </div>

              ))}

              <div className="home-preview-footer">
                <BellRing size={18} />
                Personalized reminders enabled
              </div>

            </div>

          </div>

        </div>

      </div>

      {/* Features Section */}

      <div className="home-features" id="features">

        <div className="home-container">

          <div className="home-section-heading">

            <span>FEATURES</span>

            <h2>
              Everything you need to manage your medicines
            </h2>

            <p>
              Simple tools to keep your medication routine organized.
            </p>

          </div>

          <div className="home-feature-grid">

            {features.map((feature) => {

              const Icon = feature.icon;

              return (

                <div
                  className="home-feature-card"
                  key={feature.title}
                >

                  <div className="home-feature-icon">
                    <Icon size={26} />
                  </div>

                  <h3>{feature.title}</h3>

                  <p>{feature.description}</p>

                </div>

              );
            })}

          </div>

        </div>

      </div>

      {/* How It Works */}

      <div className="home-steps" id="how-it-works">

        <div className="home-container">

          <div className="home-section-heading">

            <span>HOW IT WORKS</span>

            <h2>Get started in three simple steps</h2>

            <p>
              From prescription scanning to daily reminders.
            </p>

          </div>

          <div className="home-steps-grid">

            {steps.map((step) => {

              const Icon = step.icon;

              return (

                <div
                  className="home-step-card"
                  key={step.number}
                >

                  <div className="home-step-icon">
                    <Icon size={30} />
                    <span>{step.number}</span>
                  </div>

                  <h3>{step.title}</h3>

                  <p>{step.description}</p>

                </div>

              );
            })}

          </div>

        </div>

      </div>

      {/* Call To Action */}

      <div className="home-container">

        <div className="home-cta">

          <Sparkles size={36} />

          <h2>
            Ready to simplify your medication routine?
          </h2>

          <p>
            Create your PillSync account and organize
            your medications today.
          </p>

          <button
            className="home-white-btn"
            onClick={onSignup}
          >
            Create Free Account
            <ArrowRight size={19} />
          </button>

        </div>

      </div>

      {/* Footer */}

      <footer className="home-footer">

        <div className="home-container">

          <div className="home-footer-content">

            <div className="home-logo">

              <div className="home-logo-icon">
                <Pill />
              </div>

              <span>
                Pill<span>Sync</span>
              </span>

            </div>

            <div className="home-footer-links">
              <a href="#home">Home</a>
              <a href="#features">Features</a>
              <a href="#how-it-works">How It Works</a>
            </div>

          </div>

          <div className="home-disclaimer">

            <ShieldCheck size={18} />

            <p>
              PillSync is a medication organization tool.
              Always verify AI-extracted information with
              your prescription. PillSync does not provide
              medical advice.
            </p>

          </div>

          <div className="home-copyright">
            © {new Date().getFullYear()} PillSync.
            All rights reserved. Developed by <b>Anish Chakraborty</b>.
          </div>

        </div>

      </footer>

    </div>
  );
}