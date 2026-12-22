import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import { authConfig } from "@/auth.config";

const { auth } = NextAuth(authConfig);

export default auth((req) => {
  const { nextUrl } = req;
  const pathname = nextUrl.pathname;

  // Bebaskan endpoint Auth.js, health check, dan aset publik statis
  if (
    pathname.startsWith("/api/auth") ||
    pathname === "/api/health" ||
    // API server-to-server website publik AI Academy (dilindungi header x-academy-api-key)
    pathname.startsWith("/api/public/academy/") ||
    // API publik baca-saja artikel untuk karyakita-ai.vercel.app/artikel (hanya status PUBLISHED)
    pathname === "/api/public/articles" ||
    pathname.startsWith("/api/public/articles/") ||
    pathname.startsWith("/_next") ||
    pathname.startsWith("/images") ||
    pathname === "/favicon.ico"
  ) {
    return NextResponse.next();
  }

  const isLoggedIn = Boolean(req.auth?.user?.email);
  const isClaimed = Boolean(req.auth?.user?.claimed && req.auth?.user?.id);

  // Endpoint API Onboarding: wajib login Google, boleh belum klaim slot
  if (pathname.startsWith("/api/onboarding")) {
    if (!isLoggedIn) {
      return NextResponse.json(
        { error: "Sesi Google belum aktif. Silakan masuk terlebih dahulu." },
        { status: 401 }
      );
    }
    return NextResponse.next();
  }

  // Endpoint API studio lainnya: wajib login Google DAN sudah klaim profil Co-Founder
  if (pathname.startsWith("/api/")) {
    if (!isLoggedIn) {
      return NextResponse.json(
        { error: "Sesi belum aktif. Silakan masuk terlebih dahulu." },
        { status: 401 }
      );
    }
    if (!isClaimed) {
      return NextResponse.json(
        { error: "Pilih dan klaim profil Co-Founder di halaman onboarding terlebih dahulu." },
        { status: 403 }
      );
    }
    return NextResponse.next();
  }

  // Halaman publik showcase portofolio (/) dan (/tentang)
  if (pathname === "/" || pathname === "/tentang") {
    if (isLoggedIn && !isClaimed) {
      return NextResponse.redirect(new URL("/onboarding", nextUrl.origin));
    }
    return NextResponse.next();
  }

  // Halaman /login
  if (pathname === "/login") {
    if (isLoggedIn && isClaimed) {
      return NextResponse.redirect(new URL("/", nextUrl.origin));
    }
    if (isLoggedIn && !isClaimed) {
      return NextResponse.redirect(new URL("/onboarding", nextUrl.origin));
    }
    return NextResponse.next();
  }

  // Halaman /onboarding
  if (pathname === "/onboarding") {
    if (!isLoggedIn) {
      return NextResponse.redirect(new URL("/login", nextUrl.origin));
    }
    if (isClaimed) {
      return NextResponse.redirect(new URL("/", nextUrl.origin));
    }
    return NextResponse.next();
  }

  // Seluruh halaman workspace internal (/tugas, /tim, /klien, /keuangan, /monev)
  if (!isLoggedIn) {
    const loginUrl = new URL("/login", nextUrl.origin);
    loginUrl.searchParams.set("callbackUrl", pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (!isClaimed) {
    return NextResponse.redirect(new URL("/onboarding", nextUrl.origin));
  }

  return NextResponse.next();
});

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|images/).*)"],
};
