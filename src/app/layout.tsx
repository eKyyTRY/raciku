import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import localFont from "next/font/local";
import { NavProgress } from "@/components/nav-progress";
import "./globals.css";

const jakarta = localFont({
  src: [
    { path: "./fonts/PlusJakartaSans-400.ttf", weight: "400", style: "normal" },
    { path: "./fonts/PlusJakartaSans-500.ttf", weight: "500", style: "normal" },
    { path: "./fonts/PlusJakartaSans-600.ttf", weight: "600", style: "normal" },
    { path: "./fonts/PlusJakartaSans-700.ttf", weight: "700", style: "normal" },
    { path: "./fonts/PlusJakartaSans-800.ttf", weight: "800", style: "normal" },
  ],
  variable: "--font-jakarta",
  // The landing page has its own fonts. Load Jakarta weights only when used.
  preload: false,
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Raciku — Resep untung, bukan cuma rasa",
    template: "%s · Raciku",
  },
  description:
    "Platform manajemen bisnis F&B untuk UMKM: HPP otomatis, harga berbasis margin, stok, kasir, dan laba.",
  applicationName: "Raciku",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180" }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Raciku",
  },
};

export const viewport: Viewport = {
  themeColor: "#EA580C",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id" className={jakarta.variable} data-scroll-behavior="smooth">
      <body>
        <NavProgress>{children}</NavProgress>
      </body>
    </html>
  );
}
