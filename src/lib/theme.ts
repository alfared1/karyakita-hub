/**
 * Tema tampilan Hub: Terang | Gelap | Otomatis (ikut sistem). Disimpan di localStorage
 * `karyakita-theme`; class `dark` dipasang di <html> sebelum render pertama oleh THEME_INIT_SCRIPT
 * (lihat app/layout.tsx), sehingga reload di Mode Gelap tidak berkedip putih.
 */
export type ThemePref = "light" | "dark" | "system";
export const THEME_KEY = "karyakita-theme";
export const THEME_PREFS: ThemePref[] = ["light", "dark", "system"];
const THEME_EVENT = "karyakita:theme";

/** Warna bilah status browser HP (meta theme-color) per tema. */
export const THEME_COLOR = { light: "#F8FAF9", dark: "#08110E" } as const;

/** Skrip blocking kecil di <head>. Harus mandiri (tanpa import) dan tidak boleh melempar galat. */
export const THEME_INIT_SCRIPT = `(function(){try{var k="${THEME_KEY}",p=localStorage.getItem(k);if(p!=="dark"&&p!=="system")p="light";var d=p==="dark"||(p==="system"&&window.matchMedia("(prefers-color-scheme: dark)").matches),e=document.documentElement;e.classList.toggle("dark",d);e.style.colorScheme=d?"dark":"light";e.setAttribute("data-theme",p);e.setAttribute("data-mode",d?"dark":"light");var c=d?"${THEME_COLOR.dark}":"${THEME_COLOR.light}";document.querySelectorAll('meta[name="theme-color"]').forEach(function(m){m.setAttribute("content",c)})}catch(_){}})();`;

const isPref = (v: unknown): v is ThemePref => v === "light" || v === "dark" || v === "system";

export function readThemePref(): ThemePref {
  if (typeof window === "undefined") return "light";
  try {
    const v = window.localStorage.getItem(THEME_KEY);
    return isPref(v) ? v : "light";
  } catch {
    return "light";
  }
}

const systemDark = () => typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches;

export const resolveTheme = (pref: ThemePref): "light" | "dark" => (pref === "dark" || (pref === "system" && systemDark()) ? "dark" : "light");

/** Terapkan tema ke <html> tanpa transisi warna sesaat (menghindari kilatan saat beralih). */
export function applyTheme(pref: ThemePref) {
  const root = document.documentElement;
  const dark = resolveTheme(pref) === "dark";
  root.classList.add("kk-theme-switching");
  root.classList.toggle("dark", dark);
  root.style.colorScheme = dark ? "dark" : "light";
  root.setAttribute("data-theme", pref);
  root.setAttribute("data-mode", dark ? "dark" : "light");
  // Langsung (tanpa menunggu render React); <ThemeColorMeta /> menyusul dengan nilai yang sama.
  document
    .querySelectorAll('meta[name="theme-color"]')
    .forEach((m) => m.setAttribute("content", dark ? THEME_COLOR.dark : THEME_COLOR.light));
  // Dua frame: gaya baru sudah dilukis sebelum transisi diaktifkan kembali.
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove("kk-theme-switching")));
}

export function setThemePref(pref: ThemePref) {
  try {
    window.localStorage.setItem(THEME_KEY, pref);
  } catch {
    /* mode privat: tema tetap berlaku untuk sesi ini */
  }
  applyTheme(pref);
  window.dispatchEvent(new CustomEvent(THEME_EVENT));
}

/** Untuk useSyncExternalStore: perubahan dari tab lain, kontrol lain, dan tema sistem (mode Otomatis). */
export function subscribeTheme(onChange: () => void) {
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  const onSystem = () => {
    if (readThemePref() === "system") applyTheme("system");
    onChange();
  };
  const onStorage = (e: StorageEvent) => {
    if (e.key !== THEME_KEY) return;
    applyTheme(readThemePref());
    onChange();
  };
  mq.addEventListener("change", onSystem);
  window.addEventListener("storage", onStorage);
  window.addEventListener(THEME_EVENT, onChange);
  return () => {
    mq.removeEventListener("change", onSystem);
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(THEME_EVENT, onChange);
  };
}
