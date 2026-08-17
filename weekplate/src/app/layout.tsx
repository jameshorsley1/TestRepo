import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { NavBar } from "@/components/NavBar";
import "./globals.css";

export const metadata: Metadata = {
  title: "WeekPlate — weekly meal plans & grocery lists",
  description: "Plan a week of Australian-friendly meals around what's already in your kitchen, then turn it into a Woolworths/Coles shopping list.",
  manifest: "/manifest.json",
  icons: {
    icon: "/icons/icon-192.png",
    apple: "/icons/icon-192.png",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "WeekPlate",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#1a9c5f",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-AU">
      <body className="min-h-screen">
        <NavBar />
        <main className="mx-auto max-w-3xl px-4 py-6 pb-24">{children}</main>
        {/* Same hand-rolled install-a-PWA pattern as the root site's
            js/register-sw.js — see public/service-worker.js. */}
        <Script src="/register-sw.js" strategy="afterInteractive" />
      </body>
    </html>
  );
}
