import type { Metadata } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-mono",
  display: "swap",
});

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
    <html lang="en" className={`${plusJakartaSans.variable} ${jetbrainsMono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
