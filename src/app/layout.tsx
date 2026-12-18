import type { Metadata } from "next";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/components/auth/auth-provider";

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

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={`${inter.variable} ${plusJakarta.variable}`}>
      <body className="min-h-screen bg-[#F5F5F7] text-[#1D1D1F] antialiased selection:bg-[#EEF5F2] selection:text-[#0F4C3A]">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
