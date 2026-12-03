const { neon } = require('@neondatabase/serverless');

const DATABASE_URL = process.env.DATABASE_URL || 'postgresql://neondb_owner:npg_bQdFl06uxoGT@ep-weathered-wave-a1cvijle-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require';
const EXPECTED_CFO_PIN = process.env.ADMIN_CFO_SECRET_PIN || '192837';
const APP_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://karyakita-ai.vercel.app';
const MAYAR_ACADEMY_URL = process.env.NEXT_PUBLIC_MAYAR_ACADEMY_URL || 'https://karyakita.myr.id/pl/ai-academy-karyakita-batch-1';

const WAITING_STATUSES = ['WAITING_FULL_100', 'LOCKED_WAITING_DP', 'WAITING_FINAL_50'];
const VERIFIED_STATUSES = ['DP_50_VERIFIED', 'PAID_100_VERIFIED'];
const CANCELLED_STATUSES = ['CANCELLED', 'EXPIRED'];

function isAuthorized(req, body) {
  const pin = req.headers['x-cfo-pin'] || (req.query && req.query.pin) || (body && body.pin);
  return pin === EXPECTED_CFO_PIN;
}

function getOrderExpiresAt(order) {
  if (order && order.fulfillmentJson && typeof order.fulfillmentJson === 'object' && order.fulfillmentJson.paymentExpiresAt) {
    return order.fulfillmentJson.paymentExpiresAt;
  }
  const baseMs = order && order.createdAt ? new Date(order.createdAt).getTime() : Date.now();
  return new Date(baseMs + 24 * 60 * 60 * 1000).toISOString();
}

async function expireStaleOrdersIfNeeded(sql, orders) {
  const nowMs = Date.now();
  const expiredIds = [];
  for (const order of orders) {
    if (!WAITING_STATUSES.includes(order.paymentGateStatus)) continue;
    const expIso = getOrderExpiresAt(order);
    const expMs = Date.parse(expIso);
    if (!Number.isNaN(expMs) && expMs <= nowMs) {
      order.paymentGateStatus = 'EXPIRED';
      expiredIds.push(order);
    }
  }

  for (const order of expiredIds) {
    const nextFulfillment = {
      ...(order.fulfillmentJson && typeof order.fulfillmentJson === 'object' ? order.fulfillmentJson : {}),
      expiredAt: new Date().toISOString(),
      expiredReason: 'Batas waktu pembayaran 24 jam telah berakhir secara otomatis.'
    };
    await sql`
      UPDATE "PublicOrder"
      SET "paymentGateStatus" = 'EXPIRED'::"PaymentGateStatus",
          "fulfillmentJson" = ${JSON.stringify(nextFulfillment)}::jsonb,
          "updatedAt" = NOW()
      WHERE "id" = ${order.id};
    `;
    const logId = 'log-exp-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);
    await sql`
      INSERT INTO "OrderAuditLog" ("id", "orderId", "actorName", "action", "beforeStatus", "afterStatus", "note", "createdAt")
      VALUES (
        ${logId},
        ${order.id},
        'System Expiry Guard',
        'AUTO_EXPIRE_ORDER',
        'WAITING',
        'EXPIRED',
        'Pesanan melewati batas waktu pembayaran 24 jam dan otomatis ditandai Kedaluwarsa.',
        NOW()
      );
    `;
  }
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

    if (req.method === 'GET') {
      if (!isAuthorized(req)) {
        return res.status(401).json({
          success: false,
          error: 'PIN CFO tidak valid atau belum dimasukkan.'
        });
      }

      const filter = (req.query && req.query.filter) || 'all';
      const allOrders = await sql`
        SELECT * FROM "PublicOrder"
        ORDER BY "updatedAt" DESC
        LIMIT 200;
      `;

      await expireStaleOrdersIfNeeded(sql, allOrders);

      const orderIds = allOrders.map(o => o.id);
      const logsByOrder = {};
      if (orderIds.length > 0) {
        const recentLogs = await sql`
          SELECT * FROM "OrderAuditLog"
          ORDER BY "createdAt" DESC
          LIMIT 400;
        `;
        for (const log of recentLogs) {
          if (!logsByOrder[log.orderId]) logsByOrder[log.orderId] = [];
          if (logsByOrder[log.orderId].length < 4) {
            logsByOrder[log.orderId].push(log);
          }
        }
      }

      const enriched = allOrders.map(o => ({
        ...o,
        contractValueIdr: Number(o.contractValueIdr || 0),
        requiredAmountIdr: Number(o.requiredAmountIdr || 0),
        auditLogs: logsByOrder[o.id] || []
      }));

      const filteredOrders = enriched.filter(o => {
        if (filter === 'verifying') return o.paymentGateStatus === 'VERIFYING_PROOF';
        if (filter === 'waiting') return WAITING_STATUSES.includes(o.paymentGateStatus);
        if (filter === 'verified') return VERIFIED_STATUSES.includes(o.paymentGateStatus);
        if (filter === 'rejected') return o.paymentGateStatus === 'REJECTED_PROOF';
        if (filter === 'cancelled') return CANCELLED_STATUSES.includes(o.paymentGateStatus);
        return true;
      });

      const counts = {
        all: enriched.length,
        verifying: enriched.filter(o => o.paymentGateStatus === 'VERIFYING_PROOF').length,
        waiting: enriched.filter(o => WAITING_STATUSES.includes(o.paymentGateStatus)).length,
        verified: enriched.filter(o => VERIFIED_STATUSES.includes(o.paymentGateStatus)).length,
        rejected: enriched.filter(o => o.paymentGateStatus === 'REJECTED_PROOF').length,
        cancelled: enriched.filter(o => CANCELLED_STATUSES.includes(o.paymentGateStatus)).length
      };

      const cashRows = await sql`
        SELECT "currentCashIdr", "targetCashIdr" FROM "GraduationCashCounter" WHERE "id" = 'karyakita_cash' LIMIT 1;
      `;
      const cash = cashRows && cashRows.length > 0
        ? { currentCashIdr: Number(cashRows[0].currentCashIdr || 0), targetCashIdr: Number(cashRows[0].targetCashIdr || 3500000) }
        : { currentCashIdr: 0, targetCashIdr: 3500000 };

      const mayarMode = (process.env.MAYAR_MODE || 'PAYMENT_LINK').toUpperCase();
      const hasApiKey = Boolean(process.env.MAYAR_API_KEY && process.env.MAYAR_API_KEY.trim());
      const isProduction = process.env.MAYAR_IS_PRODUCTION === 'true';

      return res.status(200).json({
        success: true,
        orders: filteredOrders,
        counts,
        currentCashIdr: cash.currentCashIdr,
        targetCashIdr: cash.targetCashIdr,
        gateway: {
          activeGatewayProvider: 'mayar',
          mayarMode,
          isMayarConfigured: Boolean(MAYAR_ACADEMY_URL) || hasApiKey,
          isMayarProduction: isProduction,
          operationalState: Boolean(MAYAR_ACADEMY_URL) || isProduction ? 'PRODUCTION_GO_LIVE' : 'SANDBOX_SIMULATION',
          paymentLinkUrl: MAYAR_ACADEMY_URL,
          webhookEndpoint: `${APP_URL}/api/webhooks/mayar`,
          redirectUrl: `${APP_URL}/status/terima-kasih`,
          settlementAccount: {
            bankName: 'Bank Syariah Indonesia (BSI · 451)',
            accountNo: '7350300672',
            accountHolder: 'Syauqi Muhammad Al Fatih (CEO)'
          }
        }
      });
    }

    if (req.method === 'POST') {
      let body = req.body;
      if (typeof body === 'string') {
        try { body = JSON.parse(body); } catch (e) {}
      }

      if (!isAuthorized(req, body)) {
        return res.status(401).json({ success: false, error: 'PIN CFO tidak valid.' });
      }

      const action = body?.action || 'SYNC_ALL_HUB';

      if (action === 'SANDBOX_SIMULATE') {
        const orderCode = String(body?.orderCode || '').trim();
        const methodCode = String(body?.methodCode || 'GOPAY').trim();
        if (!orderCode) {
          return res.status(400).json({ success: false, error: 'Kode order wajib dipilih untuk simulasi.' });
        }

        const orderRows = await sql`SELECT * FROM "PublicOrder" WHERE "orderCode" = ${orderCode} LIMIT 1;`;
        if (!orderRows || orderRows.length === 0) {
          return res.status(404).json({ success: false, error: `Pesanan ${orderCode} tidak ditemukan.` });
        }
        const order = orderRows[0];

        let afterStatus = 'PAID_100_VERIFIED';
        if (order.scheme === 'B2B_DP_50_50' && order.paymentGateStatus === 'LOCKED_WAITING_DP') {
          afterStatus = 'DP_50_VERIFIED';
        }

        const acadRows = await sql`SELECT state FROM studio_state WHERE key = 'academy_settings' LIMIT 1;`;
        const acad = (acadRows && acadRows[0] && acadRows[0].state) || {};
        const waGroupLink = acad.waGroupLink || 'https://chat.whatsapp.com/BY0bTaIxQE22VwmM9jxgoQ?s=cl&p=a&iam=2';
        const zoomLink = acad.zoomLink || 'https://meet.google.com/karyakita-ai-academy-batch1';
        const promptPackUrl = acad.promptPackUrl || `${APP_URL}/resources/karyakita-prompt-pack-v1.pdf`;

        let fulfillmentJson = order.fulfillmentJson && typeof order.fulfillmentJson === 'object' ? { ...order.fulfillmentJson } : {};
        if (afterStatus === 'PAID_100_VERIFIED') {
          fulfillmentJson = order.scheme === 'PUBLIC_FULL_100'
            ? { ...fulfillmentJson, waGroupLink, zoomLink, promptPackUrl, message: 'Simulasi Settlement Sandbox berhasil.' }
            : { ...fulfillmentJson, projectFilesUrl: 'https://drive.google.com/drive/folders/karyakita-master-handoff', message: 'Simulasi pelunasan B2B berhasil.' };
        }

        await sql`
          UPDATE "PublicOrder"
          SET "paymentGateStatus" = ${afterStatus}::"PaymentGateStatus",
              "paymentMethod" = ${methodCode},
              "verifiedById" = 'Sandbox Gateway Simulator (Hub)',
              "verifiedAt" = NOW(),
              "fulfillmentJson" = ${JSON.stringify(fulfillmentJson)}::jsonb,
              "updatedAt" = NOW()
          WHERE "id" = ${order.id};
        `;

        const simLogId = 'log-sim-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);
        await sql`
          INSERT INTO "OrderAuditLog" ("id", "orderId", "actorName", "action", "beforeStatus", "afterStatus", "note", "createdAt")
          VALUES (
            ${simLogId},
            ${order.id},
            'Sandbox Simulator (Hub)',
            'GATEWAY_SANDBOX_SETTLEMENT',
            ${order.paymentGateStatus},
            ${afterStatus},
            ${`Simulasi webhook settlement (${methodCode}) berhasil dari KaryaKita Hub.`},
            NOW()
          );
        `;

        if (!VERIFIED_STATUSES.includes(order.paymentGateStatus)) {
          const addCash = Number(order.requiredAmountIdr || 0);
          await sql`
            UPDATE "GraduationCashCounter"
            SET "currentCashIdr" = "currentCashIdr" + ${addCash}, "updatedAt" = NOW()
            WHERE "id" = 'karyakita_cash';
          `;
        }

        return res.status(200).json({
          success: true,
          orderCode,
          afterStatus,
          message: `Simulasi Settlement sukses untuk ${orderCode} (${methodCode}) -> ${afterStatus}`
        });
      }

      // Default: SYNC_ALL_HUB
      const orders = await sql`SELECT * FROM "PublicOrder" ORDER BY "createdAt" DESC LIMIT 200;`;
      const stateRows = await sql`SELECT state FROM studio_state WHERE key = 'main_state' LIMIT 1;`;
      const state = (stateRows && stateRows[0] && stateRows[0].state) || {};
      if (!Array.isArray(state.projects)) state.projects = [];
      if (!Array.isArray(state.cashflow)) state.cashflow = [];
      if (!Array.isArray(state.auditLogs)) state.auditLogs = [];

      let syncedCount = 0;
      const now = Date.now();
      const todayStr = new Date().toISOString().split('T')[0];

      for (const order of orders) {
        if (order.scheme === 'B2B_DP_50_50') {
          const projId = `proj-${order.orderCode}`;
          const existingIdx = state.projects.findIndex(p => p.id === projId || p.orderCode === order.orderCode);
          const projData = {
            id: projId,
            orderCode: order.orderCode,
            title: order.serviceTitle || 'Proyek B2B Web',
            clientName: order.customerName,
            customerWhatsapp: order.customerWhatsapp,
            unitId: order.unitCode || 'agency',
            contractValueIdr: Number(order.contractValueIdr || 0),
            paymentGateStatus: order.paymentGateStatus,
            dpProofUrl: order.proofUrl || '',
            dpVerifiedById: order.verifiedById || '',
            dpVerifiedAt: order.verifiedAt ? new Date(order.verifiedAt).toISOString().split('T')[0] : '',
            deadline: todayStr,
            _updatedAt: now
          };

          if (existingIdx !== -1) {
            state.projects[existingIdx] = { ...state.projects[existingIdx], ...projData };
          } else {
            state.projects.unshift({ ...projData, status: 'IN_PROGRESS', createdById: 'web_portal', leadId: null, tasks: [] });
          }
          syncedCount++;
        }

        if (VERIFIED_STATUSES.includes(order.paymentGateStatus)) {
          const cfId = `cf-${order.orderCode}-${order.paymentGateStatus === 'DP_50_VERIFIED' ? 'dp50' : 'paid100'}`;
          if (!state.cashflow.some(c => c.id === cfId)) {
            state.cashflow.unshift({
              id: cfId,
              date: order.verifiedAt ? new Date(order.verifiedAt).toISOString().split('T')[0] : todayStr,
              type: 'INCOME',
              unitId: order.unitCode || (order.scheme === 'PUBLIC_FULL_100' ? 'academy' : 'agency'),
              category: order.scheme === 'PUBLIC_FULL_100' ? 'AI Academy' : 'Proyek B2B',
              amountIdr: Number(order.requiredAmountIdr || 0),
              description: `${order.serviceTitle} (${order.customerName}) - ${order.orderCode}`,
              proofUrl: order.proofUrl || '',
              createdById: 'cfo_sync',
              _updatedAt: now
            });
          }
        }
      }

      state.auditLogs.unshift({
        id: `aud-sync-${now}`,
        actorName: 'KaryaKita Hub CFO Desk',
        action: 'SYNC_ALL_HUB_ORDERS',
        entity: 'PublicOrder -> studio_state',
        details: `${syncedCount} proyek B2B & entri kas terverifikasi disinkronkan dari antrean web.`,
        timestamp: new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }) + ' WIB',
        _updatedAt: now
      });
      state.auditLogs = state.auditLogs.slice(0, 300);

      await sql`
        INSERT INTO studio_state (key, state, updated_at)
        VALUES ('main_state', ${JSON.stringify(state)}::jsonb, NOW())
        ON CONFLICT (key)
        DO UPDATE SET state = EXCLUDED.state, updated_at = NOW();
      `;

      return res.status(200).json({
        success: true,
        synced: syncedCount,
        totalOrders: orders.length,
        message: `Berhasil menyinkronkan ${orders.length} pesanan web (${syncedCount} proyek B2B) ke KaryaKita Hub OS.`
      });
    }

    return res.status(405).json({ success: false, error: 'Method not allowed' });
  } catch (err) {
    console.error('[Hub Admin Orders API Error]:', err);
    return res.status(500).json({
      success: false,
      error: err.message || 'Gagal memuat antrean pembayaran.'
    });
  }
};
