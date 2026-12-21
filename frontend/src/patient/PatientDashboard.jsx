
import { driver } from "driver.js";
import "driver.js/dist/driver.css";

import { useCallback, useEffect, useState } from "react";
import {
  Pill,
  CalendarClock,
  Activity,
  RefreshCw,
  FileText,
  History,
  ScanLine,
  ArrowUpRight,
  HeartPulse,
  HelpCircle,
} from "lucide-react";

import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Tooltip,
} from "recharts";

import { useNavigate } from "react-router-dom";

import api from "../api/client";
import DoseList from "../components/DoseList";
import MedicineForm from "../components/MedicineForm";
import ScheduleForm from "../components/ScheduleForm";
import ModuleHeader from "../components/ModuleHeader";
import MedicineInformationCard from "../components/MedicineInformationCard";

function getList(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.results)) return data.results;
  return [];
}

function Metric({ icon: Icon, label, value, description }) {
  return (
    <div className="metric-card">
      <div className="metric-icon">
        <Icon size={21} />
      </div>
      <p>{label}</p>
      <h2>{value}</h2>
      <span>{description}</span>
    </div>
  );
}

function AdherenceCard({ stats }) {
  const percentage = Math.min(
    100,
    Math.max(0, Number(stats?.adherence_percent) || 0)
  );

  const hasRecords = Number(stats?.eligible_doses) > 0;

  const chartData = [
    { name: "Adherence", value: percentage },
    { name: "Remaining", value: 100 - percentage },
  ];

  return (
    <section
      className="dashboard-panel adherence-chart-card"
      data-tour="patient-adherence"
    >
      <div className="adherence-chart-heading">
        <div>
          <span className="eyebrow">MEDICATION PERFORMANCE</span>
          <h2>Adherence overview</h2>
        </div>

        <div className="adherence-chart-icon">
          <Activity size={20} />
        </div>
      </div>

      <div className="adherence-chart-content">
        <div className="adherence-pie-wrapper">
          <ResponsiveContainer width="100%" height={175}>
            <PieChart>
              <Pie
                data={chartData}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                innerRadius={55}
                outerRadius={75}
                paddingAngle={2}
                startAngle={90}
                endAngle={-270}
                stroke="none"
              >
                <Cell fill="#0d9488" />
                <Cell fill="#e5f2ef" />
              </Pie>

              <Tooltip
                formatter={(value) => `${value.toFixed(1)}%`}
              />
            </PieChart>
          </ResponsiveContainer>

          <div className="adherence-pie-center">
            <strong>{percentage.toFixed(0)}%</strong>
            <span>Adherence</span>
          </div>
        </div>

        <div className="adherence-chart-details">
          <div>
            <span className="adherence-dot taken-dot" />
            <div>
              <strong>{stats?.taken ?? 0}</strong>
              <small>Doses taken</small>
            </div>
          </div>

          <div>
            <span className="adherence-dot remaining-dot" />
            <div>
              <strong>{stats?.pending ?? 0}</strong>
              <small>Pending doses</small>
            </div>
          </div>

          <div>
            <span className="adherence-dot skipped-dot" />
            <div>
              <strong>{stats?.skipped ?? 0}</strong>
              <small>Doses skipped</small>
            </div>
          </div>
        </div>
      </div>

      {!hasRecords && (
        <p className="adherence-no-records">
          Your adherence chart will reflect your dose records once
          scheduled doses are available.
        </p>
      )}
    </section>
  );
}

function QuickActions({ navigate }) {
  const actions = [
    {
      title: "Prescription",
      description: "Scan and import a prescription",
      icon: ScanLine,
      path: "/app/scan",
    },
    {
      title: "Reports",
      description: "View medication reports",
      icon: FileText,
      path: "/app/reports",
    },
    {
      title: "Medication History",
      description: "View your saved medicines",
      icon: History,
      path: "/app/reports",
    },
  ];

  return (
    <section
      className="dashboard-panel quick-actions-card"
      data-tour="quick-actions"
    >
      <div className="quick-actions-heading">
        <div>
          <span className="eyebrow">SHORTCUTS</span>
          <h2>Quick Actions</h2>
        </div>

        <ArrowUpRight size={21} />
      </div>

      <div className="quick-actions-list">
        {actions.map((action) => {
          const Icon = action.icon;

          return (
            <button
              type="button"
              className="quick-action-item"
              key={action.title}
              onClick={() => navigate(action.path)}
            >
              <span className="quick-action-icon">
                <Icon size={21} />
              </span>

              <span className="quick-action-text">
                <strong>{action.title}</strong>
                <small>{action.description}</small>
              </span>

              <ArrowUpRight
                size={17}
                className="quick-action-arrow"
              />
            </button>
          );
        })}
      </div>
    </section>
  );
}

export default function PatientDashboard({ user }) {
  const navigate = useNavigate();

  const [medicines, setMedicines] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [doses, setDoses] = useState([]);
  const [stats, setStats] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatingDoseIds, setUpdatingDoseIds] = useState([]);
  const load = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [m, s, d, a] = await Promise.all([
        api.get("/medicines/"),
        api.get("/schedules/"),
        api.get("/doses/today/"),
        api.get("/analytics/adherence/"),
      ]);

      setMedicines(getList(m.data));
      setSchedules(getList(s.data));
      setDoses(getList(d.data));
      setStats(a.data || {});
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          "Unable to load dashboard data. Check your backend server."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function addMedicine(data) {
    await api.post("/medicines/", data);
    await load();
  }

  async function addSchedule(data) {
    await api.post("/schedules/", data);
    await load();
  }

  
async function recordDose(id, newStatus) {
  const previousDose = doses.find((dose) => dose.id === id);

  if (!previousDose || previousDose.status !== "pending") {
    return;
  }

  // Immediately reflect the selected status in the interface.
  setDoses((current) =>
    current.map((dose) =>
      dose.id === id
        ? { ...dose, status: newStatus }
        : dose
    )
  );

  setUpdatingDoseIds((current) => [...current, id]);
  setError("");

  try {
    const response = await api.post(
      `/doses/${id}/log/`,
      { status: newStatus }
    );

    // Keep the server-confirmed dose data.
    setDoses((current) =>
      current.map((dose) =>
        dose.id === id
          ? { ...dose, ...response.data }
          : dose
      )
    );

    // Refresh only the affected dashboard summaries.
    // Do not reload the entire dashboard or show its loading screen.
    Promise.all([
      api.get("/medicines/"),
      api.get("/analytics/adherence/"),
    ])
      .then(([medicineResponse, adherenceResponse]) => {
        setMedicines(getList(medicineResponse.data));
        setStats(adherenceResponse.data || {});
      })
      .catch(() => {
        // The dose was recorded successfully.
        // Summary data can be refreshed using the dashboard Refresh button.
      });

  } catch (err) {
    // Restore the original dose status if the server rejects the request.
    setDoses((current) =>
      current.map((dose) =>
        dose.id === id
          ? previousDose
          : dose
      )
    );

    setError(
      err.response?.data?.detail ||
      "Unable to record this dose. Please try again."
    );

  } finally {
    setUpdatingDoseIds((current) =>
      current.filter((doseId) => doseId !== id)
    );
  }
}


  function startDashboardTour() {
    const tour = driver({
      showProgress: true,
      animate: true,
      smoothScroll: true,
      allowClose: true,
      overlayOpacity: 0.65,
      stagePadding: 8,
      stageRadius: 12,

      nextBtnText: "Next",
      prevBtnText: "Previous",
      doneBtnText: "Finish",

      steps: [
        {
          element: '[data-tour="patient-welcome"]',
          popover: {
            title: "Welcome to your Patient Dashboard",
            description:
              "This is your personal medication workspace. Manage your medicines, schedules, daily doses, inventory and medication activity from here.",
            side: "bottom",
            align: "start",
          },
        },
        {
          element: '[data-tour="patient-metrics"]',
          popover: {
            title: "Your Medication Overview",
            description:
              "Quickly see how many medicines you have saved and how many dosage schedules you have configured.",
            side: "bottom",
          },
        },
        {
          element: '[data-tour="patient-adherence"]',
          popover: {
            title: "Adherence Overview",
            description:
              "Track your recorded doses, including taken, pending and skipped doses. The chart summarizes your medication adherence.",
            side: "left",
          },
        },
        {
          element: '[data-tour="add-medicine"]',
          popover: {
            title: "Add a Medicine",
            description:
              "Save a medicine with its name, strength, dosage form, available stock and optional instructions.",
            side: "right",
          },
        },
        {
          element: '[data-tour="create-schedule"]',
          popover: {
            title: "Create a Dosage Schedule",
            description:
              "Select a saved medicine, enter its scheduled times in 24-hour format and choose the schedule start date.",
            side: "right",
          },
        },
        {
          element: '[data-tour="medicine-information"]',
          popover: {
            title: "Medicine Information",
            description:
              "Explore educational medicine information and access external medicine references.",
            side: "right",
          },
        },
        {
          element: '[data-tour="medicine-search"]',
          popover: {
            title: "Search for Medicine Information",
            description:
              "Enter a medicine name or strength to search for information through an external reference source.",
            side: "top",
          },
        },
        {
          element: '[data-tour="condition-information"]',
          popover: {
            title: "Common Conditions",
            description:
              "Select a condition to explore educational information, example medicine ingredients and important safety considerations.",
            side: "top",
          },
        },
        {
          element: '[data-tour="medicine-sources"]',
          popover: {
            title: "External Medicine Sources",
            description:
              "Explore medicine information through Tata 1mg, Apollo Pharmacy, PharmEasy, Truemeds and Drugs.com. These links open external search results.",
            side: "top",
          },
        },
        {
          element: '[data-tour="today-doses"]',
          popover: {
            title: "Today's Doses",
            description:
              "Review your scheduled doses. Record each pending dose as Taken or Skipped to update your medication activity.",
            side: "left",
          },
        },
        {
          element: '[data-tour="medicine-inventory"]',
          popover: {
            title: "Medicine Inventory",
            description:
              "Check your saved medicines and their currently recorded stock quantities.",
            side: "left",
          },
        },
        {
          element: '[data-tour="quick-actions"]',
          popover: {
            title: "Quick Actions",
            description:
              "Use these shortcuts to access prescription scanning, reports and medication history.",
            side: "left",
          },
        },
        {
          element: '[data-tour="medical-disclaimer"]',
          popover: {
            title: "Important Healthcare Notice",
            description:
              "PillSync records user-reported dose events. Its educational information does not replace professional medical advice.",
            side: "top",
          },
        },
      ],
    });

    tour.drive();
  }

  if (loading) {
    return (
      <div className="loading-state">
        Loading your dashboard...
      </div>
    );
  }

  return (
    <section className="dashboard-content">

      <div data-tour="patient-welcome">
        <ModuleHeader
          badge="PATIENT WORKSPACE"
          title={`Good day, ${user?.name?.split(" ")[0] || "there"}`}
          description="Manage your medicines and daily medication activity."
          icon={HeartPulse}
          actions={
            <>
              <button
                type="button"
                className="refresh-button"
                onClick={startDashboardTour}
              >
                <HelpCircle size={16} />
                Guided Tour
              </button>

              <button
                type="button"
                className="refresh-button"
                onClick={load}
              >
                <RefreshCw size={16} />
                Refresh
              </button>
            </>
          }
        />
      </div>

      {error && (
        <div className="dashboard-error">
          {error}
        </div>
      )}

      <div
        className="metrics-grid"
        data-tour="patient-metrics"
      >
        <Metric
          icon={Pill}
          label="Medicines"
          value={medicines.length}
          description="Saved medicines"
        />

        <Metric
          icon={CalendarClock}
          label="Schedules"
          value={schedules.length}
          description="Configured schedules"
        />

        <AdherenceCard stats={stats} />
      </div>

      <div className="dashboard-grid">
        <div className="dashboard-column">

          <MedicineForm onCreate={addMedicine} />

          <ScheduleForm
            medicines={medicines}
            onCreate={addSchedule}
          />

          <MedicineInformationCard />

        </div>

        <div className="dashboard-column">

          <DoseList
  doses={doses}
  onLog={recordDose}
  updatingDoseIds={updatingDoseIds}
/>

          <section
            className="dashboard-panel"
            data-tour="medicine-inventory"
          >
            <h2>Medicine inventory</h2>

            {medicines.length === 0 ? (
              <p className="muted-text">
                No medicines added yet.
              </p>
            ) : (
              medicines.map((m) => (
                <div
                  className="inventory-row"
                  key={m.id}
                >
                  <div>
                    <strong>{m.name}</strong>
                    <p>
                      {m.strength || "Strength not specified"}
                    </p>
                  </div>

                  <span>
                    {m.stock_quantity} units
                  </span>
                </div>
              ))
            )}
          </section>

          <QuickActions navigate={navigate} />

        </div>
      </div>

      <p
        className="medical-disclaimer"
        data-tour="medical-disclaimer"
      >
        PillSync records user-reported dose events. It does not verify
        ingestion or replace professional healthcare advice.
      </p>

    </section>
  );
}
