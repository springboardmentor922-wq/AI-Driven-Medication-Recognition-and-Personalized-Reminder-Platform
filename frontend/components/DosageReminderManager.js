"use client";
import React, { useState, useEffect, useCallback, useRef } from "react";
import { useAuth, useSchedule } from "@/hooks";
import { Bell, CheckCircle2, Clock, Pill, X } from "lucide-react";

const DISMISSED_STORAGE_KEY = "pillsync_dismissed_dose_popups";

function getDoseReminderKey(dose) {
  return `${dose.id}_${dose.date || ""}_${dose.snoozedUntil || dose.scheduledTime || ""}`;
}

function getCurrentHHMM() {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

function isDoseDueNow(dose) {
  if (!dose) return false;
  if (dose.status === "snoozed" && dose.snoozedUntil) {
    return new Date(dose.snoozedUntil).getTime() <= Date.now();
  }
  if (dose.status === "pending" && dose.scheduledTime) {
    return getCurrentHHMM() >= String(dose.scheduledTime);
  }
  return false;
}

function playReminderChime() {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    [523.25, 659.25].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.08, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.26);
    });
  } catch {
    // Ignore audio autoplay restrictions
  }
}

function showBrowserNotification(dose) {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission !== "granted") return;

  try {
    const title = `💊PillSync Dose Reminder: ${dose.medicineName}`;
    const body = `${dose.dosagePerIntake || 1} ${dose.dosageUnit || "tablet"}(s)${dose.strength ? ` (${dose.strength})` : ""
      } scheduled at ${dose.scheduledTime}${dose.instructions ? ` — ${dose.instructions}` : ""}`;

    const notif = new Notification(title, {
      body,
      icon: "/logo.png",
      tag: getDoseReminderKey(dose),
      requireInteraction: true,
    });
    notif.onclick = () => {
      window.focus();
      notif.close();
    };
  } catch {
    // Ignore notification errors in restricted contexts
  }
}

export default function DosageReminderManager() {
  const { user, isAuthenticated } = useAuth();
  const { todayDoses, markTaken, snooze, refresh } = useSchedule();
  const [activeAlerts, setActiveAlerts] = useState([]);
  const [busyId, setBusyId] = useState(null);
  const notifiedKeysRef = useRef(new Set());

  const getDismissedSet = useCallback(() => {
    if (typeof window === "undefined") return new Set();
    try {
      const raw = sessionStorage.getItem(DISMISSED_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return new Set(Array.isArray(parsed) ? parsed : []);
    } catch {
      return new Set();
    }
  }, []);

  const markDismissed = useCallback(
    (key) => {
      if (typeof window === "undefined") return;
      const set = getDismissedSet();
      set.add(key);
      try {
        sessionStorage.setItem(DISMISSED_STORAGE_KEY, JSON.stringify([...set]));
      } catch {
        // Ignore storage quota errors
      }
    },
    [getDismissedSet]
  );

  const evaluateDueDoses = useCallback(() => {
    if (!isAuthenticated || user?.role === "admin" || user?.role === "caregiver") {
      setActiveAlerts([]);
      return;
    }

    const dismissed = getDismissedSet();
    const due = (todayDoses || []).filter((dose) => {
      if (!isDoseDueNow(dose)) return false;
      const key = getDoseReminderKey(dose);
      return !dismissed.has(key);
    });

    setActiveAlerts(due);

    // Fire browser popup & chime once per new due dose key
    let playedChime = false;
    due.forEach((dose) => {
      const key = getDoseReminderKey(dose);
      if (!notifiedKeysRef.current.has(key)) {
        notifiedKeysRef.current.add(key);
        showBrowserNotification(dose);
        if (!playedChime) {
          playReminderChime();
          playedChime = true;
        }
      }
    });
  }, [isAuthenticated, user?.role, todayDoses, getDismissedSet]);

  useEffect(() => {
    evaluateDueDoses();
    const checkTimer = setInterval(evaluateDueDoses, 15000);
    const refreshTimer = setInterval(() => {
      if (isAuthenticated) refresh();
    }, 60000);

    return () => {
      clearInterval(checkTimer);
      clearInterval(refreshTimer);
    };
  }, [evaluateDueDoses, isAuthenticated, refresh]);

  // Allow manual test popup from PortalHeader notification menu
  useEffect(() => {
    const handleTestPopup = () => {
      const sampleDose = (todayDoses || []).find((d) => d.status === "pending" || d.status === "snoozed") || {
        id: "test_reminder",
        medicineName: "Sample Medication",
        strength: "500 mg",
        dosagePerIntake: 1,
        dosageUnit: "tablet",
        scheduledTime: getCurrentHHMM(),
        instructions: "Take with water after meals",
        date: new Date().toISOString().split("T")[0],
        status: "pending",
        isTest: true,
      };
      playReminderChime();
      showBrowserNotification(sampleDose);
      setActiveAlerts((prev) => {
        const exists = prev.some((a) => a.id === sampleDose.id);
        return exists ? prev : [sampleDose, ...prev];
      });
    };

    window.addEventListener("pillsync-test-reminder", handleTestPopup);
    return () => window.removeEventListener("pillsync-test-reminder", handleTestPopup);
  }, [todayDoses]);

  const handleDismiss = (dose) => {
    if (!dose.isTest) {
      markDismissed(getDoseReminderKey(dose));
    }
    setActiveAlerts((prev) => prev.filter((a) => a.id !== dose.id));
  };

  const handleTake = async (dose) => {
    if (dose.isTest) {
      handleDismiss(dose);
      return;
    }
    setBusyId(dose.id);
    try {
      await markTaken(dose.id);
      markDismissed(getDoseReminderKey(dose));
      setActiveAlerts((prev) => prev.filter((a) => a.id !== dose.id));
    } finally {
      setBusyId(null);
    }
  };

  const handleSnooze = async (dose, minutes = 15) => {
    if (dose.isTest) {
      handleDismiss(dose);
      return;
    }
    setBusyId(dose.id);
    try {
      await snooze(dose.id, minutes);
      markDismissed(getDoseReminderKey(dose));
      setActiveAlerts((prev) => prev.filter((a) => a.id !== dose.id));
    } finally {
      setBusyId(null);
    }
  };

  if (!isAuthenticated || activeAlerts.length === 0) {
    return null;
  }

  return (
    <div
      className="fixed bottom-4 right-4 z-50 w-[calc(100vw-2rem)] max-w-sm space-y-3"
      role="dialog"
      aria-live="assertive"
      aria-label="Medication Dosage Reminder"
    >
      {activeAlerts.slice(0, 3).map((dose) => (
        <div
          key={dose.id}
          className="bg-white border-2 border-[#0b386b] shadow-2xl rounded-xl overflow-hidden animate-in fade-in slide-in-from-bottom-4"
        >
          <div className="bg-[#0b386b] text-white px-4 py-2.5 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider">
              <Bell className="w-4 h-4 text-amber-300 animate-bounce" />
              <span>PillSync Dosage Time Reminder</span>
            </div>
            <button
              type="button"
              onClick={() => handleDismiss(dose)}
              className="text-slate-200 hover:text-white p-0.5 cursor-pointer"
              title="Dismiss reminder"
              aria-label="Dismiss reminder"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-4 space-y-3 text-xs">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 bg-blue-50 border border-blue-200 text-[#0b386b] rounded-lg flex items-center justify-center shrink-0">
                <Pill className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="font-extrabold text-sm text-slate-900 truncate">
                  {dose.medicineName}
                  {dose.strength ? (
                    <span className="ml-1.5 text-xs font-mono font-semibold text-slate-600">
                      ({dose.strength})
                    </span>
                  ) : null}
                </div>
                <div className="text-slate-600 mt-0.5 font-medium">
                  Scheduled: <span className="font-mono font-bold text-slate-900">{dose.scheduledTime}</span> •{" "}
                  {dose.dosagePerIntake || 1} {dose.dosageUnit || "tablet"}(s)
                </div>
                {dose.instructions && (
                  <div className="text-slate-600 italic mt-1 bg-slate-50 border border-slate-200 px-2 py-1 rounded">
                    {dose.instructions}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                disabled={busyId === dose.id}
                onClick={() => handleTake(dose)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold rounded-lg transition-colors cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{busyId === dose.id ? "Saving..." : "Mark Taken"}</span>
              </button>
              <button
                type="button"
                disabled={busyId === dose.id}
                onClick={() => handleSnooze(dose, 15)}
                className="inline-flex items-center justify-center gap-1 px-3 py-2 bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 font-bold rounded-lg transition-colors cursor-pointer"
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Snooze 15m</span>
              </button>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
