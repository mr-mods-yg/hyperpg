import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "HyperPG — A fast, safe desktop client for PostgreSQL",
  description:
    "Browse schemas, edit tables with staged transactional saves, run SQL, filter and sort in PostgreSQL, and export to CSV, JSON, SQL or Excel. Lightweight native app for Windows and Linux.",
  keywords: [
    "PostgreSQL",
    "database client",
    "Postgres GUI",
    "SQL editor",
    "database browser",
    "HyperPG",
  ],
  openGraph: {
    title: "HyperPG — PostgreSQL, made effortless",
    description:
      "A lightweight desktop client for browsing and editing PostgreSQL databases safely. Free for Windows and Linux.",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
