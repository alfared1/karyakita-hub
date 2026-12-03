const { neon } = require('@neondatabase/serverless');

const DATABASE_URL = process.env.DATABASE_URL || 'postgresql://neondb_owner:npg_bQdFl06uxoGT@ep-weathered-wave-a1cvijle-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require';
const EXPECTED_CFO_PIN = process.env.ADMIN_CFO_SECRET_PIN || '192837';
const APP_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://karyakita-ai.vercel.app';

// Helper WhatsApp notification sender via Meta Cloud API
async function sendWhatsAppNotification(toPhone, messageText) {
  const token = process.env.WHATSAPP_ACCESS_TOKEN || process.env.WA_CLOUD_TOKEN;
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID || process.env.WA_PHONE_NUMBER_ID;

  if (!token || !phoneId || !toPhone) {
    return false;
  }

  const cleanPhone = toPhone.replace(/\D/g, '');
  const recipient = cleanPhone.startsWith('0') ? '62' + cleanPhone.slice(1) : cleanPhone;

  try {
    const url = `https://graph.facebook.com/v22.0/${phoneId}/messages`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: recipient,
        type: 'text',
        text: { body: messageText }
      })
    });
    return res.ok;
  } catch (err) {
    console.warn('[WA Notification Warning]:', err.message);
    return false;
  }
}

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, x-cfo-pin');
  res.setHeader('Cache-Control', 'no-store, no-cache');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  try {
    let body = req.body;
    if (typeof body === 'string') {
      try { body = JSON.parse(body); } catch (e) {}
    }

    const {
      projectId,
      orderCode: inputOrderCode,
      action = 'APPROVE_DP_50',
      rejectionReason,
      proofUrl,
      verifiedDate,
      actorId = 'novita',
      actorName = 'Novita Rani (CFO)',
      pin
    } = body || {};

    if (!projectId && !inputOrderCode) {
      return res.status(400).json({ success: false, error: 'projectId atau orderCode wajib disertakan.' });
    }

    const sql = neon(DATABASE_URL);

    // 1. Ambil main_state dari studio_state
    const rows = await sql`SELECT state FROM studio_state WHERE key = 'main_state' LIMIT 1;`;
    if (!rows || rows.length === 0 || !rows[0].state) {
      return res.status(500).json({ success: false, error: 'main_state tidak ditemukan di database.' });
    }

    const state = rows[0].state;
    if (!Array.isArray(state.projects)) state.projects = [];
    if (!Array.isArray(state.cashflow)) state.cashflow = [];
    if (!Array.isArray(state.auditLogs)) state.auditLogs = [];

    // Cari project di state
    const projIndex = state.projects.findIndex(p => 
      (projectId && p.id === projectId) || 
      (inputOrderCode && (p.orderCode === inputOrderCode || p.id === `proj-${inputOrderCode}`))
    );

    const project = projIndex !== -1 ? state.projects[projIndex] : null;
    const orderCode = inputOrderCode || (project ? (project.orderCode || project.id.replace('proj-', '')) : null);

    // Maker-Checker Rule
    if (project && project.createdById === actorId && !['novita', 'hilwa'].includes(actorId) && pin !== EXPECTED_CFO_PIN) {
      return res.status(403).json({
        success: false,
        error: 'Prinsip Maker-Checker: Pembuat proyek dilarang mengesahkan pembayaran sendiri! Otorisasi harus dilakukan oleh CFO (Novita Rani), COO (Hilwa Mufida), atau masukkan PIN CFO.'
      });
    }

    // 2. Ambil data PublicOrder dari database Neon
    let existingOrder = null;
    if (orderCode) {
      const orderRows = await sql`
        SELECT * FROM "PublicOrder" WHERE "orderCode" = ${orderCode} LIMIT 1;
      `;
      if (orderRows && orderRows.length > 0) {
        existingOrder = orderRows[0];
      }
    }

    const todayStr = verifiedDate || new Date().toISOString().split('T')[0];
    const finalProofUrl = proofUrl || (project ? project.dpProofUrl : '') || (existingOrder ? existingOrder.proofUrl : '') || '';

    let afterStatus = 'DP_50_VERIFIED';
    let auditAction = 'APPROVE_PAYMENT';
    let auditNote = `Pembayaran DP 50% disahkan oleh ${actorName}.`;
    let isApproval = false;
    let paymentAmount = 0;

    if (action === 'APPROVE_FULL_100') {
      afterStatus = 'PAID_100_VERIFIED';
      auditAction = 'APPROVE_PAYMENT_FULL';
      isApproval = true;
      paymentAmount = existingOrder
        ? Math.max(0, Number(existingOrder.contractValueIdr) - (existingOrder.paymentGateStatus === 'WAITING_FINAL_50' ? Number(existingOrder.requiredAmountIdr) : 0))
        : (project ? project.contractValueIdr / 2 : 0);
      if (existingOrder && existingOrder.scheme === 'B2B_DP_50_50' && existingOrder.paymentGateStatus !== 'DP_50_VERIFIED' && existingOrder.paymentGateStatus !== 'WAITING_FINAL_50') {
        paymentAmount = Number(existingOrder.requiredAmountIdr);
      }
      auditNote = `Pelunasan 100% disahkan sebesar Rp${paymentAmount.toLocaleString('id-ID')} oleh ${actorName}. Seluruh kewajiban lunas.`;
    } else if (action === 'APPROVE_DP_50' || action === 'APPROVE') {
      const isPublic = existingOrder && existingOrder.scheme === 'PUBLIC_FULL_100';
      const isFinalPhase = existingOrder && (existingOrder.paymentGateStatus === 'WAITING_FINAL_50' || (existingOrder.paymentGateStatus === 'VERIFYING_PROOF' && existingOrder.scheme === 'B2B_DP_50_50' && Number(existingOrder.requiredAmountIdr) > 0 && Number(existingOrder.contractValueIdr) > 0 && existingOrder.verifiedById));
      afterStatus = isPublic || isFinalPhase ? 'PAID_100_VERIFIED' : 'DP_50_VERIFIED';
      auditAction = afterStatus === 'PAID_100_VERIFIED' ? 'APPROVE_PAYMENT_FULL' : 'APPROVE_PAYMENT_DP';
      isApproval = true;
      paymentAmount = existingOrder ? Number(existingOrder.requiredAmountIdr) : (project ? project.contractValueIdr / 2 : 0);
      auditNote = `Pembayaran (${afterStatus}) disahkan sebesar Rp${paymentAmount.toLocaleString('id-ID')} oleh ${actorName}.`;
    } else if (action === 'REQUEST_FINAL_50') {
      afterStatus = 'WAITING_FINAL_50';
      auditAction = 'REQUEST_FINAL_50';
      auditNote = `Tagihan pelunasan 50% diterbitkan oleh ${actorName}. Batas waktu pembayaran 24 jam.`;
    } else if (action === 'REJECT') {
      afterStatus = 'REJECTED_PROOF';
      auditAction = 'REJECT_PAYMENT';
      auditNote = `Bukti pembayaran ditolak oleh ${actorName}: ${rejectionReason || 'Bukti transfer tidak valid/mutasi belum masuk'}`;
    } else if (action === 'CANCEL') {
      afterStatus = 'CANCELLED';
      auditAction = 'CANCEL_ORDER';
      auditNote = `Pesanan dibatalkan oleh ${actorName}: ${rejectionReason || 'Dibatalkan oleh admin keuangan.'}`;
    }

    // 2b. Ambil academy_settings terbaru dari studio_state agar link Grup WA & Zoom selalu sinkron
    let academySettings = {
      waGroupLink: process.env.NEXT_PUBLIC_ACADEMY_WA_GROUP_URL || 'https://chat.whatsapp.com/BY0bTaIxQE22VwmM9jxgoQ?s=cl&p=a&iam=2',
      zoomLink: process.env.NEXT_PUBLIC_ACADEMY_ZOOM_URL || 'https://meet.google.com/karyakita-ai-academy-batch1',
      promptPackUrl: process.env.NEXT_PUBLIC_ACADEMY_PROMPT_PACK_URL || `${APP_URL}/resources/karyakita-prompt-pack-v1.pdf`
    };
    try {
      const acadRows = await sql`SELECT state FROM studio_state WHERE key = 'academy_settings' LIMIT 1;`;
      if (acadRows && acadRows.length > 0 && acadRows[0].state) {
        academySettings = { ...academySettings, ...acadRows[0].state };
      }
    } catch (e) {
      console.warn('[Academy Settings Read Fallback]:', e.message);
    }

    // 3. Update tabel PublicOrder & OrderAuditLog di database Neon
    if (existingOrder) {
      let existingFulfillment = {};
      if (existingOrder.fulfillmentJson && typeof existingOrder.fulfillmentJson === 'object') {
        existingFulfillment = existingOrder.fulfillmentJson;
      }

      let fulfillmentPayload = null;
      if (afterStatus === 'PAID_100_VERIFIED') {
        if (existingOrder.scheme === 'PUBLIC_FULL_100') {
          fulfillmentPayload = JSON.stringify({
            ...existingFulfillment,
            zoomLink: academySettings.zoomLink,
            waGroupLink: academySettings.waGroupLink,
            promptPackUrl: academySettings.promptPackUrl,
            message: 'Selamat! Pembayaran Anda telah disahkan oleh CFO KaryaKita Hub. Silakan gabung ke grup koordinasi.'
          });
        } else {
          fulfillmentPayload = JSON.stringify({
            ...existingFulfillment,
            projectFilesUrl: 'https://drive.google.com/drive/folders/karyakita-master-handoff',
            message: 'Seluruh kewajiban lunas. Berkas master final dan hak cipta telah diserahkan.'
          });
        }
      } else if (afterStatus === 'WAITING_FINAL_50') {
        const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
        fulfillmentPayload = JSON.stringify({
          ...existingFulfillment,
          paymentExpiresAt: expiresAt,
          finalInvoiceNote: 'Proyek telah memasuki tahap finalisasi. Silakan selesaikan pelunasan 50% sebelum batas waktu berakhir.'
        });
      } else if (afterStatus === 'CANCELLED') {
        fulfillmentPayload = JSON.stringify({
          ...existingFulfillment,
          cancelledAt: new Date().toISOString(),
          cancellationReason: rejectionReason || 'Dibatalkan oleh admin keuangan.'
        });
      }

      const orderLogId = 'log-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);

      await sql`
        UPDATE "PublicOrder"
        SET 
          "paymentGateStatus" = ${afterStatus}::"PaymentGateStatus",
          "rejectionReason" = ${(action === 'REJECT' || action === 'CANCEL') ? (rejectionReason || (action === 'CANCEL' ? 'Dibatalkan oleh admin keuangan.' : 'Bukti transfer tidak valid')) : null},
          "verifiedById" = ${(isApproval || action === 'REJECT') ? actorName : existingOrder.verifiedById},
          "verifiedAt" = ${isApproval ? new Date().toISOString() : existingOrder.verifiedAt},
          "fulfillmentJson" = ${fulfillmentPayload ? fulfillmentPayload : (existingOrder.fulfillmentJson ? JSON.stringify(existingOrder.fulfillmentJson) : null)}::jsonb,
          "updatedAt" = NOW()
        WHERE "orderCode" = ${orderCode};
      `;

      await sql`
        INSERT INTO "OrderAuditLog" ("id", "orderId", "actorName", "action", "beforeStatus", "afterStatus", "note", "createdAt")
        VALUES (
          ${orderLogId},
          ${existingOrder.id},
          ${actorName},
          ${auditAction},
          ${existingOrder.paymentGateStatus},
          ${afterStatus},
          ${auditNote},
          NOW()
        );
      `;

      // Jika disetujui, update kas di GraduationCashCounter
      if (isApproval) {
        await sql`
          UPDATE "GraduationCashCounter"
          SET 
            "currentCashIdr" = "currentCashIdr" + ${paymentAmount},
            "updatedAt" = NOW()
          WHERE "id" = 'karyakita_cash';
        `;
      }
    }

    // 4. Update main_state (projects & cashflow & auditLogs) di studio_state
    const now = Date.now();
    if (project) {
      project.paymentGateStatus = afterStatus;
      project.dpVerifiedById = actorId;
      project.dpVerifiedAt = todayStr;
      project.dpProofUrl = finalProofUrl;
      project._updatedAt = now;
      state.projects[projIndex] = project;
    }

    let createdCashEntry = null;
    if (isApproval && (project || existingOrder)) {
      const isDp50 = afterStatus === 'DP_50_VERIFIED';
      const cashflowId = `cf-${orderCode || project.id}-${isDp50 ? 'dp50' : 'paid100'}`;
      const existingCashIndex = state.cashflow.findIndex(c => c.id === cashflowId);
      const unitId = (project && project.unitId) || (existingOrder && existingOrder.unitCode) || 'academy';
      const titleLabel = (project && project.title) || (existingOrder && existingOrder.serviceTitle) || orderCode;
      const clientLabel = (project && project.clientName) || (existingOrder && existingOrder.customerName) || 'Klien';

      createdCashEntry = {
        id: cashflowId,
        date: todayStr,
        type: 'INCOME',
        unitId,
        projectId: project ? project.id : null,
        category: (state.units && state.units[unitId]?.name) || (existingOrder?.scheme === 'PUBLIC_FULL_100' ? 'AI Academy' : 'Proyek B2B'),
        amountIdr: paymentAmount || (project ? project.contractValueIdr / 2 : 0),
        description: `${existingOrder?.scheme === 'PUBLIC_FULL_100' ? 'Pendaftaran Lunas' : (isDp50 ? 'DP 50%' : 'Pelunasan 100%')} ${titleLabel} (${clientLabel})`,
        proofUrl: finalProofUrl,
        createdById: actorId,
        _updatedAt: now
      };

      if (existingCashIndex !== -1) {
        state.cashflow[existingCashIndex] = { ...state.cashflow[existingCashIndex], ...createdCashEntry };
      } else {
        state.cashflow.unshift(createdCashEntry);
      }
    }

    state.auditLogs.unshift({
      id: `aud-hub-${now}-${Math.random().toString(36).slice(2, 6)}`,
      actorName: actorName,
      action: auditAction,
      entity: `Order/Project: ${project ? project.title : orderCode}`,
      details: auditNote,
      timestamp: new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }) + ' WIB',
      _updatedAt: now
    });

    if (state.auditLogs.length > 300) {
      state.auditLogs = state.auditLogs.slice(0, 300);
    }

    await sql`
      UPDATE studio_state
      SET state = ${JSON.stringify(state)}::jsonb, updated_at = NOW()
      WHERE key = 'main_state';
    `;

    // 5. Kirim Notifikasi Otomatis ke WhatsApp Klien
    const targetWhatsapp = (existingOrder && existingOrder.customerWhatsapp) || (project && project.customerWhatsapp);
    const targetCustomerName = (existingOrder && existingOrder.customerName) || (project && project.clientName) || 'Klien';

    if (targetWhatsapp) {
      let notifMsg = '';
      if (isApproval) {
        notifMsg = `*Halo ${targetCustomerName}!*\n\nPembayaran Anda untuk pesanan *${orderCode}* telah *DISETUJUI & DISAHKAN* oleh Novita (CFO KaryaKita) melalui Dashboard KaryaKita Hub.\n\nCek status & akses layanan Anda di:\n${APP_URL}/status/${orderCode}\n\nTerima kasih telah berkolaborasi bersama KaryaKita Studio!`;
      } else if (action === 'REQUEST_FINAL_50') {
        const payLink = (existingOrder && existingOrder.magicLinkToken) ? `${APP_URL}/pay/${existingOrder.magicLinkToken}` : `${APP_URL}/status/${orderCode}`;
        notifMsg = `*Halo ${targetCustomerName}!*\n\nProyek pesanan *${orderCode}* telah selesai dan siap serah terima. Silakan selesaikan *Pelunasan 50%* melalui tautan berikut (batas waktu 24 jam):\n${payLink}\n\nTerima kasih!`;
      } else if (action === 'CANCEL') {
        notifMsg = `*Halo ${targetCustomerName}*,\n\nPesanan *${orderCode}* telah dibatalkan oleh tim keuangan KaryaKita dengan catatan:\n"${rejectionReason || 'Dibatalkan oleh admin keuangan.'}"`;
      } else {
        notifMsg = `*Halo ${targetCustomerName}*,\n\nMohon maaf, bukti transfer untuk pesanan *${orderCode}* belum dapat kami sahkan dengan alasan:\n"${rejectionReason || 'Bukti transfer tidak sesuai / mutasi belum tercatat'}"\n\nSilakan unggah ulang bukti yang benar di:\n${APP_URL}/status/${orderCode}`;
      }

      await sendWhatsAppNotification(targetWhatsapp, notifMsg);
    }

    return res.status(200).json({
      success: true,
      message: `Transaksi pesanan ${orderCode} berhasil diproses dengan status ${afterStatus}.`,
      afterStatus,
      orderCode,
      projectId: project ? project.id : null,
      cashflowEntry: createdCashEntry
    });
  } catch (err) {
    console.error('[Verify Payment API Error]:', err);
    return res.status(500).json({ success: false, error: err.message || 'Gagal memproses verifikasi transaksi.' });
  }
};
