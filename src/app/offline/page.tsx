import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Offline — KaryaKita Hub",
  robots: { index: false, follow: false },
};

export const dynamic = "force-static";

/*
 * Halaman ini disajikan Service Worker saat perangkat offline. Saat itu CSS & JS /_next tidak
 * tersedia, jadi gaya ditulis inline dan tombol "Coba Lagi" diikat lewat skrip inline kecil
 * (tetap berfungsi tanpa hidrasi React). Form GET menjadi cadangan bila JavaScript mati.
 */
const OFFLINE_CSS = `
.kk-off{position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;padding:24px;padding-bottom:calc(24px + env(safe-area-inset-bottom));background:#F8FAF9;color:#0F172A;font-family:var(--font-jakarta),"Plus Jakarta Sans",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;-webkit-font-smoothing:antialiased}
.kk-off-card{width:100%;max-width:360px;text-align:center}
.kk-off-logo{display:block;margin:0 auto 24px;width:64px;height:64px}
.kk-off-tile{fill:#0F4C3A}.kk-off-k{fill:#FFFFFF}
.kk-off h1{color:#0F172A;margin:0;font-size:22px;line-height:1.25;font-weight:700;letter-spacing:-0.02em}
.kk-off p{margin:10px 0 0;font-size:14.5px;line-height:1.55;color:#64748B}
.kk-off form{margin:28px 0 0}
.kk-off-btn{display:inline-flex;align-items:center;justify-content:center;width:100%;height:44px;min-height:44px;border:0;border-radius:12px;background:#0F4C3A;color:#FFFFFF;font:inherit;font-size:15px;font-weight:600;cursor:pointer;-webkit-tap-highlight-color:transparent;transition:background-color .15s ease,transform .1s ease}
.kk-off-btn:hover{background:#0B3D2E}.kk-off-btn:active{transform:scale(.98)}
.kk-off-btn:focus-visible{outline:2px solid #0F4C3A;outline-offset:3px}
html.dark .kk-off{background:#08110E;color:#F1F5F4}
html.dark .kk-off p{color:#94A3A0}
html.dark .kk-off h1{color:#F1F5F4}
html.dark .kk-off-tile{fill:#FFFFFF}html.dark .kk-off-k{fill:#08110E}
html.dark .kk-off-btn{background:#1F7A5C}html.dark .kk-off-btn:hover{background:#238A68}
html.dark .kk-off-btn:focus-visible{outline-color:#6EE7B7}
`;

const RELOAD_SCRIPT = `(function(){var b=document.getElementById("kk-offline-retry");if(!b)return;b.addEventListener("click",function(e){e.preventDefault();window.location.reload();});})();`;

export default function OfflinePage() {
  return (
    <main className="kk-off kk-keep-light" data-offline-page="">
      <style dangerouslySetInnerHTML={{ __html: OFFLINE_CSS }} />
      <div className="kk-off-card">
        <svg className="kk-off-logo" viewBox="0 0 100 100" role="img" aria-label="Logo KaryaKita">
          <rect width="100" height="100" rx="22" className="kk-off-tile" />
          <g className="kk-off-k">
            <path d="M19 19 H34 V38 L19 54 Z" />
            <path d="M60.5 19 H81 L24.5 81 H19 V65 Z" />
            <path d="M57.5 55 L47.5 66.5 L60.5 81 H81 Z" />
          </g>
        </svg>
        <h1>Kamu sedang offline</h1>
        <p>Periksa koneksi internet perangkatmu, lalu muat ulang untuk kembali ke KaryaKita Hub.</p>
        <form method="get">
          <button id="kk-offline-retry" type="submit" className="kk-off-btn" data-offline-retry="">
            Coba Lagi
          </button>
        </form>
      </div>
      <script dangerouslySetInnerHTML={{ __html: RELOAD_SCRIPT }} />
    </main>
  );
}
