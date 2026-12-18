import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Meterline — LLM cost optimizer",
  description:
    "Describe your LLM workload and see what you spend, which cheaper models would do the job, and what pricing levers you are missing.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="font-sans text-slate-100 antialiased">
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
