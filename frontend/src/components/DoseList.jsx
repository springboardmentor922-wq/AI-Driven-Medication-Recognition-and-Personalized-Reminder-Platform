
import { Loader2 } from "lucide-react";

export default function DoseList({
  doses,
  onLog,
  updatingDoseIds = [],
}) {
  const updatingIds = new Set(updatingDoseIds);

  return (
    <section
      className="panel"
      data-tour="today-doses"
    >
      <div className="mb-4 flex items-center justify-between">
        <h3 className="section-title">
          Today's doses
        </h3>

        <span className="text-xs text-slate-500">
          {doses.length} scheduled
        </span>
      </div>

      {doses.length === 0 ? (
        <p className="text-sm text-slate-500">
          No doses scheduled today. Add a medicine and schedule first.
        </p>
      ) : (
        <div className="space-y-3">
          {doses.map((d) => {
            const isUpdating = updatingIds.has(d.id);
            const isPending = d.status === "pending";
            const isTaken = d.status === "taken";
            const isSkipped = d.status === "skipped";

            return (
              <div
                key={d.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 p-3"
              >
                <div>
                  <p className="font-semibold">
                    {d.medicine_name}
                  </p>

                  <p className="text-sm text-slate-500">
                    {d.medicine_strength || "Strength not entered"}
                    {" · "}
                    {new Date(d.due_at).toLocaleTimeString(
                      [],
                      {
                        hour: "2-digit",
                        minute: "2-digit",
                      }
                    )}
                  </p>

                  <p className="mt-1 text-xs capitalize text-slate-500">
                    Status: {d.status}
                  </p>
                </div>

                <div className="dose-toggle-wrapper">
                  <div
                    className="dose-toggle"
                    role="group"
                    aria-label={`Record dose for ${d.medicine_name}`}
                  >
                    <button
                      type="button"
                      className={`dose-toggle-option ${
                        isTaken ? "is-active taken" : ""
                      }`}
                      aria-pressed={isTaken}
                      disabled={!isPending || isUpdating}
                      onClick={() => onLog(d.id, "taken")}
                    >
                      Taken
                    </button>

                    <button
                      type="button"
                      className={`dose-toggle-option ${
                        isSkipped ? "is-active skipped" : ""
                      }`}
                      aria-pressed={isSkipped}
                      disabled={!isPending || isUpdating}
                      onClick={() => onLog(d.id, "skipped")}
                    >
                      Skipped
                    </button>
                  </div>

                  {isUpdating && (
                    <span className="dose-saving-indicator">
                      <Loader2 size={13} className="dose-saving-spinner" />
                      Saving...
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
