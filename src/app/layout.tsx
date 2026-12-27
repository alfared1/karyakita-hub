import type { Metadata, Viewport } from "next";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/components/auth/auth-provider";
import { THEME_INIT_SCRIPT } from "@/lib/theme";
import { ThemeColorMeta } from "@/components/shared/theme-color-meta";
import { PwaInstallProvider } from "@/components/pwa/pwa-install-provider";
import { Toaster } from "@/components/ai/Toaster";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  title: "KaryaKita Hub v2.0 — Sistem Operasi Internal Studio",
  description:
    "Pusat kendali operasional, sprint mingguan, prospek klien, keuangan, dan monev KaryaKita AI & Venture Studio (STMIK Tazkia).",
  applicationName: "KaryaKita Hub",
  appleWebApp: {
    capable: true,
    title: "KaryaKita Hub",
    statusBarStyle: "default",
  },
  icons: {
    icon: [
      { url: "/images/icon-karyakita.svg", type: "image/svg+xml" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  viewportFit: "cover",
  // theme-color adaptif (Terang #F8FAF9 / Gelap #08110E) dirender <ThemeColorMeta /> agar bisa
  // mengikuti toggle tema manual; meta viewport bawaan Next dirender ulang saat navigasi.
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // suppressHydrationWarning: class `dark` & style color-scheme dipasang skrip tema sebelum hidrasi.
    <html lang="id" className={`${inter.variable} ${plusJakarta.variable}`} suppressHydrationWarning>
      <head>
        {/* Anti-kedip: tema tersimpan diterapkan sebelum render pertama (zero FOUC). */}
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="kk-canvas min-h-screen bg-[#F5F5F7] text-[#1D1D1F] antialiased selection:bg-[#EEF5F2] selection:text-[#0F4C3A]">
        <ThemeColorMeta />
        <AuthProvider>
          <PwaInstallProvider>{children}</PwaInstallProvider>
          <Toaster />
        </AuthProvider>
      </body>
    </html>
  );
}
