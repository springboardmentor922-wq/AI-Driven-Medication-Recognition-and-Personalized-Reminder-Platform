import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;

/**
 * PillSync Java AI Refill Prediction & Prescription Expiry Engine (Module 6 & Module 8)
 *
 * Pure Java 17+ implementation with zero external JAR dependencies.
 * Mirrors backend/refill_engine.py so refill forecasts and expiry checks can also
 * be executed as a standalone Java service or batch CLI utility.
 *
 * Usage:
 *   javac java/RefillPredictor.java
 *   java -cp java RefillPredictor
 */
public class RefillPredictor {

    public record MedicationInput(
            String name,
            String dosage,
            String condition,
            double remainingStock,
            double initialQuantity,
            double qtyPerDose,
            int frequencyPerDay,
            int leadTimeDays,
            int takenDosesLogged,
            int missedDosesLogged,
            String prescriptionExpiryIso // nullable, format YYYY-MM-DD
    ) {}

    public record RefillForecast(
            String name,
            String dosage,
            String condition,
            double remainingStock,
            double scheduledDailyConsumption,
            double avgDailyConsumption,
            double daysRemaining,
            String estimatedDepletionDate,
            String recommendedRefillDate,
            String urgency,
            String statusLabel,
            int stockPercent,
            Integer expiryDaysLeft,
            String expiryStatus
    ) {}

    public static RefillForecast computePrediction(MedicationInput med, int defaultThresholdDays) {
        double qtyPerDose = Math.max(med.qtyPerDose(), 0.25);
        int freqPerDay = Math.max(med.frequencyPerDay(), 1);
        double scheduledDaily = qtyPerDose * freqPerDay;
        double remaining = Math.max(med.remainingStock(), 0.0);
        double initial = Math.max(med.initialQuantity() > 0 ? med.initialQuantity() : remaining, 1.0);

        // Blend 70% scheduled rate with 30% observed adherence factor once >= 4 doses are logged
        double adherenceFactor = 1.0;
        int totalLogged = Math.max(0, med.takenDosesLogged()) + Math.max(0, med.missedDosesLogged());
        if (totalLogged >= 4) {
            double observedRate = (double) Math.max(0, med.takenDosesLogged()) / totalLogged;
            double clamped = Math.max(0.4, Math.min(observedRate, 1.15));
            adherenceFactor = 0.7 + 0.3 * clamped;
        }

        double avgDaily = round1Or2(scheduledDaily * adherenceFactor, 2);
        double effectiveDaily = Math.max(avgDaily, 0.1);

        double daysRemaining = round1Or2(remaining / effectiveDaily, 1);
        int daysInt = (int) Math.round(daysRemaining);
        LocalDate today = LocalDate.now();
        LocalDate depletionDate = today.plusDays(Math.max(daysInt, 0));

        int leadDays = med.leadTimeDays() > 0 ? med.leadTimeDays() : Math.max(defaultThresholdDays, 5);
        LocalDate recommendedRefillDate = depletionDate.minusDays(leadDays);
        if (recommendedRefillDate.isBefore(today)) {
            recommendedRefillDate = today;
        }

        String urgency;
        String statusLabel;
        if (daysRemaining <= leadDays) {
            urgency = "critical";
            statusLabel = "Refill Now";
        } else if (daysRemaining <= leadDays + 5) {
            urgency = "warning";
            statusLabel = "Refill Soon";
        } else {
            urgency = "nominal";
            statusLabel = "Stock Healthy";
        }

        int stockPercent = (int) Math.min(100, Math.max(0, Math.round((remaining / initial) * 100.0)));

        // Prescription expiry evaluation (<= 30 days = expiring_soon, < 0 = expired)
        Integer expiryDaysLeft = null;
        String expiryStatus = "valid";
        if (med.prescriptionExpiryIso() != null && !med.prescriptionExpiryIso().trim().isEmpty()) {
            try {
                String iso = med.prescriptionExpiryIso().trim();
                if (iso.length() >= 10) {
                    LocalDate expDate = LocalDate.parse(iso.substring(0, 10));
                    int diff = (int) ChronoUnit.DAYS.between(today, expDate);
                    expiryDaysLeft = diff;
                    if (diff < 0) {
                        expiryStatus = "expired";
                    } else if (diff <= 30) {
                        expiryStatus = "expiring_soon";
                    }
                }
            } catch (Exception ignored) {
                expiryDaysLeft = null;
                expiryStatus = "valid";
            }
        }

        return new RefillForecast(
                med.name(),
                med.dosage(),
                med.condition(),
                round1Or2(remaining, 1),
                round1Or2(scheduledDaily, 2),
                avgDaily,
                daysRemaining,
                depletionDate.toString(),
                recommendedRefillDate.toString(),
                urgency,
                statusLabel,
                stockPercent,
                expiryDaysLeft,
                expiryStatus
        );
    }

    private static double round1Or2(double value, int decimals) {
        double factor = Math.pow(10, decimals);
        return Math.round(value * factor) / factor;
    }

    public static void main(String[] args) {
        LocalDate today = LocalDate.now();
        List<MedicationInput> sampleRegimen = List.of(
                new MedicationInput("Amlodipine", "5 mg", "Blood Pressure", 5, 30, 1.0, 1, 5, 13, 1, today.plusDays(12).toString()),
                new MedicationInput("Metformin", "500 mg", "Diabetes", 60, 60, 1.0, 2, 5, 18, 2, today.plusDays(90).toString()),
                new MedicationInput("Atorvastatin", "20 mg", "Heart Medications", 10, 30, 1.0, 1, 5, 9, 1, today.minusDays(2).toString())
        );

        System.out.println("=== PillSync Java Refill & Prescription Expiry Forecast ===");
        for (MedicationInput med : sampleRegimen) {
            RefillForecast f = computePrediction(med, 5);
            String expiryInfo = f.expiryDaysLeft() == null
                    ? "none"
                    : f.expiryStatus() + " (" + f.expiryDaysLeft() + "d)";
            System.out.printf(
                    "%-14s %-6s | %-18s | stock=%-5.1f | daily=%-4.2f | left=%-5.1fd | refill=%s | %-13s | expiry=%s%n",
                    f.name(),
                    f.dosage(),
                    f.condition(),
                    f.remainingStock(),
                    f.avgDailyConsumption(),
                    f.daysRemaining(),
                    f.recommendedRefillDate(),
                    f.statusLabel(),
                    expiryInfo
            );
        }
    }
}
