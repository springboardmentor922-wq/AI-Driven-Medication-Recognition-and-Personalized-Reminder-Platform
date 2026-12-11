import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * PillSync Java Background Reminder Scheduler (Milestone 2 - Step 3)
 *
 * Uses Java 17+ standard library (java.net.http.HttpClient) with zero external JAR dependencies.
 * Polls the PillSync Python/Flask API to check active medication schedules and trigger due reminders.
 *
 * Usage on Windows / Linux / macOS:
 *   javac java/ReminderScheduler.java
 *   java -cp java ReminderScheduler
 *
 * Optional environment variables:
 *   PILLSYNC_API_URL   (default: http://localhost:3000/api)
 *   PILLSYNC_EMAIL     (default: doctor@pillsync.health)
 *   PILLSYNC_PASSWORD  (default: Doctor123!)
 *   POLL_SECONDS       (default: 60)
 */
public class ReminderScheduler {

    private static final String DEFAULT_API_BASE = "http://localhost:3000/api";
    private static final DateTimeFormatter TS_FMT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");

    private final HttpClient httpClient;
    private final String apiBase;
    private final String email;
    private final String password;
    private String jwtToken;

    public ReminderScheduler(String apiBase, String email, String password) {
        this.apiBase = apiBase.endsWith("/") ? apiBase.substring(0, apiBase.length() - 1) : apiBase;
        this.email = email;
        this.password = password;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(10))
                .build();
    }

    public static void main(String[] args) {
        String apiBase = envOrDefault("PILLSYNC_API_URL", DEFAULT_API_BASE);
        String email = envOrDefault("PILLSYNC_EMAIL", "doctor@pillsync.health");
        String password = envOrDefault("PILLSYNC_PASSWORD", "Doctor123!");
        int pollSeconds = parseIntOrDefault(envOrDefault("POLL_SECONDS", "60"), 60);

        ReminderScheduler scheduler = new ReminderScheduler(apiBase, email, password);
        scheduler.log("Starting PillSync Java Reminder Scheduler -> " + apiBase);

        if (!scheduler.checkHealth()) {
            scheduler.log("Warning: PillSync API health check did not return OK yet. Will retry on schedule.");
        }

        ScheduledExecutorService executor = Executors.newSingleThreadScheduledExecutor();
        executor.scheduleAtFixedRate(scheduler::runCheckCycle, 0, Math.max(10, pollSeconds), TimeUnit.SECONDS);

        Runtime.getRuntime().addShutdownHook(new Thread(() -> {
            scheduler.log("Shutting down PillSync Java Reminder Scheduler...");
            executor.shutdownNow();
        }));
    }

    private boolean checkHealth() {
        try {
            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(apiBase + "/health"))
                    .timeout(Duration.ofSeconds(8))
                    .GET()
                    .build();
            HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            log("Health status (" + resp.statusCode() + "): " + resp.body());
            return resp.statusCode() == 200;
        } catch (IOException | InterruptedException ex) {
            log("Health check error: " + ex.getMessage());
            return false;
        }
    }

    private boolean authenticate() {
        try {
            String jsonBody = String.format(
                    "{\"email\":\"%s\",\"password\":\"%s\"}",
                    escapeJson(email),
                    escapeJson(password)
            );
            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(apiBase + "/auth/login"))
                    .header("Content-Type", "application/json")
                    .timeout(Duration.ofSeconds(10))
                    .POST(HttpRequest.BodyPublishers.ofString(jsonBody))
                    .build();

            HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() == 200) {
                String token = extractJsonString(resp.body(), "token");
                if (token != null && !token.isEmpty()) {
                    this.jwtToken = token;
                    log("Authenticated with PillSync API as " + email);
                    return true;
                }
            }
            log("Authentication failed (" + resp.statusCode() + "): " + resp.body());
            return false;
        } catch (IOException | InterruptedException ex) {
            log("Authentication error: " + ex.getMessage());
            return false;
        }
    }

    private void runCheckCycle() {
        try {
            if (jwtToken == null && !authenticate()) {
                return;
            }

            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(apiBase + "/reminders/check-due"))
                    .header("Content-Type", "application/json")
                    .header("Authorization", "Bearer " + jwtToken)
                    .timeout(Duration.ofSeconds(10))
                    .POST(HttpRequest.BodyPublishers.ofString("{}"))
                    .build();

            HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() == 401) {
                log("Session token expired; re-authenticating...");
                jwtToken = null;
                if (authenticate()) {
                    runCheckCycle();
                }
                return;
            }

            if (resp.statusCode() == 200) {
                log("Reminder cycle complete -> " + resp.body());
            } else {
                log("Reminder check returned status " + resp.statusCode() + ": " + resp.body());
            }
        } catch (IOException | InterruptedException ex) {
            log("Scheduler cycle error: " + ex.getMessage());
        }
    }

    private void log(String message) {
        System.out.println("[" + LocalDateTime.now().format(TS_FMT) + "] [PillSync-Java] " + message);
    }

    private static String envOrDefault(String key, String fallback) {
        String val = System.getenv(key);
        return (val != null && !val.trim().isEmpty()) ? val.trim() : fallback;
    }

    private static int parseIntOrDefault(String raw, int fallback) {
        try {
            return Integer.parseInt(raw);
        } catch (NumberFormatException ex) {
            return fallback;
        }
    }

    private static String escapeJson(String input) {
        return input.replace("\\", "\\\\").replace("\"", "\\\"");
    }

    private static String extractJsonString(String json, String key) {
        Pattern pattern = Pattern.compile("\"" + Pattern.quote(key) + "\"\\s*:\\s*\"([^\"]+)\"");
        Matcher matcher = pattern.matcher(json);
        return matcher.find() ? matcher.group(1) : null;
    }
}
