import "./globals.css";
import AppShell from "@/components/AppShell";

export const metadata = {
  title: "PillSync | National Medication Management & Adherence Platform",
  description:
    "Official Web Platform for Medication Tracking, Prescription OCR Extraction, Reminders, and Refill Estimation under National Digital Health Mission.",
  icons : {
    icon : {
      url : "/logo.png"
    }
  }
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </head>
      <body className="min-h-screen bg-[#f8fafc] text-slate-900 antialiased">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
