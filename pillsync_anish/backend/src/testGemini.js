import { loadEnvFile } from "node:process";

loadEnvFile("backend/.env");

const API_KEY = process.env.GEMINI_API_KEY;
const MODEL = process.env.GEMINI_MODEL;

async function testGemini() {
  try {
    console.log("Testing Gemini API...");
    console.log("Model:", MODEL);

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
      {
        method: "POST",

        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": API_KEY,
        },

        signal: AbortSignal.timeout(30000),

        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: "Reply with Hello PillSync",
                },
              ],
            },
          ],
        }),
      }
    );

    const result = await response.json();

    console.log("Status:", response.status);

    if (!response.ok) {
      console.log("Error:", result.error?.status);
      console.log("Message:", result.error?.message);
      return;
    }

    console.log(
      "AI Response:",
      result.candidates?.[0]?.content?.parts?.[0]?.text
    );

  } catch (error) {
    console.log("Error name:", error.name);
    console.log("Error message:", error.message);
    console.log("Network error:", error.cause?.code);
  }
}

testGemini();