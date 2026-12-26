import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import { authConfig } from "@/auth.config";

const { auth } = NextAuth(authConfig);

const NO_STORE = "no-store, no-cache, must-revalidate, private";

function withNoStore(res: NextResponse): NextResponse {
  res.headers.set("Cache-Control", NO_STORE);
  res.headers.set("Pragma", "no-cache");
  res.headers.set("Expires", "0");
  return res;
}

function clearSessionCookies(res: NextResponse, isSecure: boolean): NextResponse {
  const names = isSecure
    ? ["__Secure-authjs.session-token", "__Host-authjs.csrf-token", "__Secure-authjs.callback-url"]
    : ["authjs.session-token", "authjs.csrf-token", "authjs.callback-url"];
  for (const name of names) {
    res.cookies.set(name, "", { maxAge: 0, expires: new Date(0), path: "/" });
    for (let i = 0; i < 4; i += 1) {
      res.cookies.set(`${name}.${i}`, "", { maxAge: 0, expires: new Date(0), path: "/" });
    }
  }
  return res;
}

export default auth((req) => {
  const { nextUrl } = req;
  const pathname = nextUrl.pathname;

  // Bebaskan endpoint Auth.js, health check, dan aset publik statis
  if (
    pathname.startsWith("/api/auth") ||
    pathname === "/api/health" ||
    // Vercel Cron: route sendiri memverifikasi Authorization: Bearer CRON_SECRET
    pathname === "/api/cron/purge-trash" ||
    // GitHub Actions (tiap 15 menit): route sendiri memverifikasi Authorization: Bearer CRON_SECRET
    pathname === "/api/cron/task-reminders" ||
    // API server-to-server website publik AI Academy (dilindungi header x-academy-api-key)
    pathname.startsWith("/api/public/academy/") ||
    // API publik baca-saja artikel untuk karyakita-ai.vercel.app/artikel (hanya status PUBLISHED)
    pathname === "/api/public/articles" ||
    pathname.startsWith("/api/public/articles/") ||
    // Gambar artikel (ArticleAsset) yang dimuat website publik
    pathname.startsWith("/api/public/media/") ||
    // QRIS resmi + data Transfer BSI untuk website publik (baca-saja, hanya QRIS aktif)
    pathname === "/api/public/qris" ||
    pathname.startsWith("/api/public/qris/") ||
    pathname.startsWith("/_next") ||
    pathname.startsWith("/images") ||
    // Aset PWA: harus terbaca Android/iOS sebelum login (manifest, service worker, ikon, offline)
    pathname === "/manifest.webmanifest" ||
    pathname === "/sw.js" ||
    pathname === "/offline" ||
    pathname.startsWith("/icons/") ||
    pathname === "/favicon.ico"
  ) {
    return NextResponse.next();
  }

  const isSecure = nextUrl.protocol === "https:";
  const sessionExpiresAt = Number(req.auth?.user?.sessionExpiresAt ?? 0);
  const sessionExpired =
    Boolean(req.auth?.user?.email) && sessionExpiresAt > 0 && Date.now() > sessionExpiresAt;

  const isLoggedIn = Boolean(req.auth?.user?.email) && !sessionExpired;
  const isClaimed = isLoggedIn && Boolean(req.auth?.user?.claimed && req.auth?.user?.id);

  // Sesi kedaluwarsa: bersihkan cookie dan perlakukan sebagai belum login.
  if (sessionExpired) {
    if (pathname.startsWith("/api/")) {
      return withNoStore(
        clearSessionCookies(
          NextResponse.json({ error: "Sesi telah berakhir. Silakan masuk kembali." }, { status: 401 }),
          isSecure
        )
      );
    }
    if (pathname === "/login" || pathname === "/onboarding" || pathname === "/" || pathname === "/tentang") {
      // Halaman publik/login tetap bisa diakses; cookies sesi basi dibersihkan.
      return withNoStore(clearSessionCookies(NextResponse.next(), isSecure));
    }
    const loginUrl = new URL("/login", nextUrl.origin);
    loginUrl.searchParams.set("callbackUrl", pathname);
    loginUrl.searchParams.set("expired", "1");
    return withNoStore(clearSessionCookies(NextResponse.redirect(loginUrl), isSecure));
  }

  // Endpoint API Onboarding: wajib login Google, boleh belum klaim slot
  if (pathname.startsWith("/api/onboarding")) {
    if (!isLoggedIn) {
      return withNoStore(
        NextResponse.json(
          { error: "Sesi Google belum aktif. Silakan masuk terlebih dahulu." },
          { status: 401 }
        )
      );
    }
    return withNoStore(NextResponse.next());
  }

  // Endpoint API studio lainnya: wajib login Google DAN sudah klaim profil Co-Founder
  if (pathname.startsWith("/api/")) {
    if (!isLoggedIn) {
      return withNoStore(
        NextResponse.json(
          { error: "Sesi belum aktif. Silakan masuk terlebih dahulu." },
          { status: 401 }
        )
      );
    }
    if (!isClaimed) {
      return withNoStore(
        NextResponse.json(
          { error: "Pilih dan klaim profil Co-Founder di halaman onboarding terlebih dahulu." },
          { status: 403 }
        )
      );
    }
    return withNoStore(NextResponse.next());
  }

  // Halaman publik showcase portofolio (/) dan (/tentang)
  if (pathname === "/" || pathname === "/tentang") {
    if (isLoggedIn && !isClaimed) {
      return NextResponse.redirect(new URL("/onboarding", nextUrl.origin));
    }
    return NextResponse.next();
  }

  // Halaman /login — biarkan halaman memverifikasi sesi lewat auth() (lengkap
  // dengan cek sessionVersion di DB). Middleware hanya punya JWT tanpa DB,
  // sehingga redirect di sini bisa loop saat sesi baru saja dicabut.
  if (pathname === "/login") {
    return withNoStore(NextResponse.next());
  }

  // Halaman /onboarding
  if (pathname === "/onboarding") {
    if (!isLoggedIn) {
      return NextResponse.redirect(new URL("/login", nextUrl.origin));
    }
    if (isClaimed) {
      return NextResponse.redirect(new URL("/", nextUrl.origin));
    }
    return withNoStore(NextResponse.next());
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

  return withNoStore(NextResponse.next());
});

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|images/).*)"],
};
