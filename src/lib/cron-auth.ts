import { timingSafeEqual } from "node:crypto";

/**
 * Verifikasi `Authorization: Bearer <CRON_SECRET>` untuk endpoint cron (Vercel Cron & GitHub Actions).
 * Tanpa secret (atau secret < 16 karakter) endpoint selalu menolak.
 */
export function isAuthorizedCron(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return false;
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
