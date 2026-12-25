import type { Metadata, Viewport } from "next";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/components/auth/auth-provider";
import { THEME_COLOR, THEME_INIT_SCRIPT } from "@/lib/theme";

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
  icons: {
    icon: "/images/icon-karyakita.svg",
  },
};

export const viewport: Viewport = {
  themeColor: THEME_COLOR.light,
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
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
