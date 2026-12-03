const { neon } = require('@neondatabase/serverless');

const DATABASE_URL = process.env.DATABASE_URL || 'postgresql://neondb_owner:npg_bQdFl06uxoGT@ep-weathered-wave-a1cvijle-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require';
const EXPECTED_CFO_PIN = process.env.ADMIN_CFO_SECRET_PIN || '192837';
const APP_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://karyakita-ai.vercel.app';

const DEFAULT_ACADEMY_SETTINGS = {
  waGroupLink:
    process.env.NEXT_PUBLIC_ACADEMY_WA_GROUP_URL ||
    'https://chat.whatsapp.com/BY0bTaIxQE22VwmM9jxgoQ?s=cl&p=a&iam=2',
  zoomLink:
    process.env.NEXT_PUBLIC_ACADEMY_ZOOM_URL ||
    'https://meet.google.com/karyakita-ai-academy-batch1',
  promptPackUrl:
    process.env.NEXT_PUBLIC_ACADEMY_PROMPT_PACK_URL ||
    `${APP_URL}/resources/karyakita-prompt-pack-v1.pdf`,
  scheduleLabel: 'Sabtu, 6 Desember 2026 · 09.30 – 12.00 WIB',
  batchBadge: 'KARYAKITA AI ACADEMY · BATCH 1',
  workshopTitle: 'Prompt Engineering Praktis & AI Workflow Mastery',
  workshopDate: 'Sabtu, 6 Desember 2026',
  workshopTime: '09.30 – 12.00 WIB (2,5 Jam Praktik)',
  workshopPlatform: 'Google Meet Interaktif'
};

function isAuthorized(req, body) {
  const pin = req.headers['x-cfo-pin'] || (req.query && req.query.pin) || (body && body.pin);
  return pin === EXPECTED_CFO_PIN;
}

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, x-cfo-pin');
  res.setHeader('Cache-Control', 'no-store, no-cache');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  try {
    const sql = neon(DATABASE_URL);

    await sql`
      CREATE TABLE IF NOT EXISTS studio_state (
        key VARCHAR(64) PRIMARY KEY,
        state JSONB NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `;

    if (req.method === 'GET') {
      const rows = await sql`
        SELECT state, updated_at FROM studio_state WHERE key = 'academy_settings' LIMIT 1;
      `;
      const saved = rows && rows.length > 0 && rows[0].state ? rows[0].state : {};
      const workshopDate = saved.workshopDate || DEFAULT_ACADEMY_SETTINGS.workshopDate;
      const workshopTime = saved.workshopTime || DEFAULT_ACADEMY_SETTINGS.workshopTime;
      const settings = {
        waGroupLink: saved.waGroupLink || DEFAULT_ACADEMY_SETTINGS.waGroupLink,
        zoomLink: saved.zoomLink || DEFAULT_ACADEMY_SETTINGS.zoomLink,
        promptPackUrl: saved.promptPackUrl || DEFAULT_ACADEMY_SETTINGS.promptPackUrl,
        scheduleLabel: saved.scheduleLabel || `${workshopDate} · ${workshopTime}`,
        batchBadge: saved.batchBadge || DEFAULT_ACADEMY_SETTINGS.batchBadge,
        workshopTitle: saved.workshopTitle || DEFAULT_ACADEMY_SETTINGS.workshopTitle,
        workshopDate,
        workshopTime,
        workshopPlatform: saved.workshopPlatform || DEFAULT_ACADEMY_SETTINGS.workshopPlatform
      };
      return res.status(200).json({
        success: true,
        settings,
        updatedAt: rows && rows.length > 0 ? rows[0].updated_at : null
      });
    }

    if (req.method === 'POST') {
      let body = req.body;
      if (typeof body === 'string') {
        try { body = JSON.parse(body); } catch (e) {}
      }

      if (!isAuthorized(req, body)) {
        return res.status(401).json({
          success: false,
          error: 'PIN CFO tidak valid. Akses ubah pengaturan AI Academy ditolak.'
        });
      }

      const waGroupLink = String(body?.waGroupLink || '').trim();
      const zoomLink = String(body?.zoomLink || '').trim();
      const promptPackUrl = String(body?.promptPackUrl || '').trim();
      const batchBadge = String(body?.batchBadge || '').trim();
      const workshopTitle = String(body?.workshopTitle || '').trim();
      const workshopDate = String(body?.workshopDate || '').trim();
      const workshopTime = String(body?.workshopTime || '').trim();
      const workshopPlatform = String(body?.workshopPlatform || '').trim();
      const scheduleLabel = String(body?.scheduleLabel || '').trim();

      if (!waGroupLink || !/^https?:\/\//i.test(waGroupLink)) {
        return res.status(400).json({
          success: false,
          error: 'Tautan Grup WhatsApp wajib diawali https:// atau http://'
        });
      }

      const rows = await sql`SELECT state FROM studio_state WHERE key = 'academy_settings' LIMIT 1;`;
      const prev = rows && rows.length > 0 && rows[0].state ? rows[0].state : {};

      const nextDate = workshopDate || prev.workshopDate || DEFAULT_ACADEMY_SETTINGS.workshopDate;
      const nextTime = workshopTime || prev.workshopTime || DEFAULT_ACADEMY_SETTINGS.workshopTime;
      const nextSettings = {
        waGroupLink,
        zoomLink: zoomLink || prev.zoomLink || DEFAULT_ACADEMY_SETTINGS.zoomLink,
        promptPackUrl: promptPackUrl || prev.promptPackUrl || DEFAULT_ACADEMY_SETTINGS.promptPackUrl,
        batchBadge: batchBadge || prev.batchBadge || DEFAULT_ACADEMY_SETTINGS.batchBadge,
        workshopTitle: workshopTitle || prev.workshopTitle || DEFAULT_ACADEMY_SETTINGS.workshopTitle,
        workshopDate: nextDate,
        workshopTime: nextTime,
        workshopPlatform: workshopPlatform || prev.workshopPlatform || DEFAULT_ACADEMY_SETTINGS.workshopPlatform,
        scheduleLabel: scheduleLabel || `${nextDate} · ${nextTime}`
      };

      await sql`
        INSERT INTO studio_state (key, state, updated_at)
        VALUES ('academy_settings', ${JSON.stringify(nextSettings)}::jsonb, NOW())
        ON CONFLICT (key)
        DO UPDATE SET state = EXCLUDED.state, updated_at = NOW();
      `;

      return res.status(200).json({
        success: true,
        message: 'Pengaturan link AI Academy berhasil disimpan dan langsung aktif di halaman peserta.',
        settings: nextSettings
      });
    }

    return res.status(405).json({ success: false, error: 'Method not allowed' });
  } catch (err) {
    console.error('[Hub Academy Settings API Error]:', err);
    return res.status(500).json({
      success: false,
      error: err.message || 'Gagal memproses pengaturan AI Academy.'
    });
  }
};
