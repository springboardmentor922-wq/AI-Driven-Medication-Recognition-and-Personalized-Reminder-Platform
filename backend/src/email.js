// Brevo REST API configuration
const BREVO_API_KEY = process.env.BREVO_API_KEY?.trim();

const BREVO_SENDER_EMAIL =
  process.env.BREVO_SENDER_EMAIL?.trim();

// Check whether email configuration is available
export const mailReady = Boolean(
  BREVO_API_KEY && BREVO_SENDER_EMAIL
);

// Send transactional email using Brevo
export async function sendEmail({ to, subject, text }) {

  // Validate email configuration
  if (!mailReady) {
    throw new Error("Brevo configuration is missing");
  }

  // Validate required email information
  if (!to || !subject || !text) {
    throw new Error("Required email information is missing");
  }

  // Send email using HTTPS instead of SMTP
  const response = await fetch(
    "https://api.brevo.com/v3/smtp/email",
    {
      method: "POST",

      // Stop waiting after 20 seconds
      signal: AbortSignal.timeout(20000),

      headers: {
        accept: "application/json",
        "Content-Type": "application/json",
        "api-key": BREVO_API_KEY,
      },

      body: JSON.stringify({

        // Verified sender information
        sender: {
          name: "PillSync",
          email: BREVO_SENDER_EMAIL,
        },

        // Recipient information
        to: [
          {
            email: to,
          },
        ],

        // Email subject
        subject: subject,

        // Plain text email content
        textContent: text,
      }),
    }
  );

  // Read Brevo API response
  const result = await response.json().catch(() => null);

  // Handle rejected requests
  if (!response.ok || !result?.messageId) {

    console.error("Brevo API Error:", {
      status: response.status,
      code: result?.code,
    });

    throw new Error(
      `Brevo email request failed (${response.status})`
    );
  }

  // Log successful API acceptance
  console.log("Brevo accepted email:", result.messageId);

  return result.messageId;
}