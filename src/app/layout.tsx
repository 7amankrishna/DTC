import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "DTC Ops AI — Fleet Optimization Suite",
  description:
    "Decision-support and optimization system for the Delhi Transport Corporation: demand prediction, schedule optimization, and disruption management.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-slate-50 text-slate-900 antialiased">{children}</body>
    </html>
  );
}
