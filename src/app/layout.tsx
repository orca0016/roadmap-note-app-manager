import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/vazirmatn";
import "./globals.css";
import "./mobile.css";

export const metadata: Metadata = {
  title: "مسیر | رود‌مپ، یادداشت و برنامه‌ریزی",
  description: "اپ آفلاین برای ساخت رود‌مپ یادگیری، یادداشت‌برداری و برنامه‌ریزی",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#0f1020",
};

// In the Android build we additionally forbid any network access from the web layer.
const CSP =
  "default-src 'self' data: blob:; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; " +
  "img-src 'self' data: blob:; font-src 'self' data:; media-src 'self' data: blob:; connect-src 'self' data: blob:; object-src 'none'";

export default function RootLayout({ children }: { children: ReactNode }) {
  const offline = process.env.CAPACITOR_BUILD === "1";
  return (
    <html lang="fa" dir="rtl" data-theme="dark" suppressHydrationWarning>
      <head>{offline ? <meta httpEquiv="Content-Security-Policy" content={CSP} /> : null}</head>
      <body className="antialiased">{children}</body>
    </html>
  );
}
