// Returns which integrations are configured (booleans only — no secrets).
// Also hosts Meta Pixel public config (GET) + Conversions API (POST) +
// customer-by-phone lookup via ?action=… + owner company docs (Hobby 12-function limit).
const {
  getPublicPixelId,
  handleMetaPublicConfig,
  handleMetaCapi,
} = require('../lib/metaCapi');
const { handleCustomerByPhone } = require('../lib/customerLookup');
const {
  assertOwner,
  listDocuments,
  uploadDocument,
  prepareUpload,
  confirmUpload,
  signedDownload,
  deleteDocument,
  getCompanyLinks,
  saveCompanyLinks,
  getStockistPharmacies,
  saveStockistPharmacies,
  upsertStockistPharmacy,
  deleteStockistPharmacy,
} = require('../lib/ownerCompanyDocs');
const {
  assertAuditViewer,
  recordAuditLog,
  getAuditLogs,
} = require('../lib/auditLog');

function bearer(req) {
  const auth = req.headers.authorization || '';
  return auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
}

async function handleAuditLogs(req, res) {
  try {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const token = bearer(req);

    if (req.method === 'GET') {
      await assertAuditViewer(token);
      const limit = Math.min(200, Math.max(1, Number(url.searchParams.get('limit') || 100)));
      const offset = Math.max(0, Number(url.searchParams.get('offset') || 0));
      const entity = url.searchParams.get('entity') || null;
      const actionType = url.searchParams.get('actionType') || url.searchParams.get('act') || null;
      const search = url.searchParams.get('search') || url.searchParams.get('q') || null;

      const result = await getAuditLogs({ limit, offset, entity, action: actionType, search });
      return res.json(result);
    }

    if (req.method === 'POST') {
      const body = req.body || {};
      let actorName = body.actor_name || '';
      let actorEmail = body.actor_email || '';

      if (token) {
        try {
          const authUser = await assertAuditViewer(token);
          if (authUser) {
            actorName = actorName || authUser.name;
            actorEmail = actorEmail || authUser.email;
          }
        } catch {
          // Allow internal or rep logging
        }
      }

      const result = await recordAuditLog({
        action_type: body.action_type || body.actionType || 'UPDATE',
        entity_type: body.entity_type || body.entityType || 'order',
        entity_ref: body.entity_ref || body.entityRef || '',
        summary: body.summary || '',
        actor_name: actorName || 'مسؤول النظام',
        actor_email: actorEmail,
        details: body.details || {},
        ip: req.headers['x-forwarded-for'] || req.socket?.remoteAddress || null,
      });

      return res.json(result);
    }

    return res.status(405).json({ ok: false, error: 'GET or POST only' });
  } catch (err) {
    console.error('[audit-logs]', err);
    return res.status(err.status || 500).json({ ok: false, error: err.message || 'Error' });
  }
}

async function handleOwnerCompanyDocs(req, res) {
  try {
    const { userId } = await assertOwner(bearer(req));
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const action = String(
      url.searchParams.get('docsAction') ||
      req.body?.docsAction ||
      req.body?.action ||
      url.searchParams.get('sub') ||
      'list'
    ).toLowerCase();

    if (req.method === 'GET' && (action === 'list' || action === 'owner-company-docs')) {
      const docs = await listDocuments();
      return res.json({ ok: true, docs });
    }
    if (req.method === 'GET' && (action === 'links' || action === 'links-get')) {
      const links = await getCompanyLinks();
      return res.json({ ok: true, links });
    }
    if (req.method === 'POST' && (action === 'links' || action === 'links-save')) {
      const links = await saveCompanyLinks(req.body?.links || req.body, userId);
      return res.json({ ok: true, links });
    }
    if (req.method === 'GET' && (action === 'pharmacies' || action === 'stockists' || action === 'pharmacies-list')) {
      const pharmacies = await getStockistPharmacies({ force: true });
      return res.json({ ok: true, pharmacies });
    }
    if (req.method === 'POST' && (action === 'pharmacies-save' || action === 'stockists-save')) {
      const pharmacies = await saveStockistPharmacies(req.body?.pharmacies || [], userId);
      return res.json({ ok: true, pharmacies });
    }
    if (req.method === 'POST' && (action === 'pharmacies-upsert' || action === 'stockists-upsert')) {
      const pharmacies = await upsertStockistPharmacy(req.body?.pharmacy || req.body, userId);
      return res.json({ ok: true, pharmacies });
    }
    if (
      (req.method === 'DELETE' || req.method === 'POST') &&
      (action === 'pharmacies-delete' || action === 'stockists-delete')
    ) {
      const id = url.searchParams.get('id') || req.body?.id;
      const pharmacies = await deleteStockistPharmacy(id, userId);
      return res.json({ ok: true, pharmacies });
    }
    if (req.method === 'GET' && action === 'url') {
      const id = url.searchParams.get('id') || req.body?.id;
      const download = String(url.searchParams.get('download') || '') === '1';
      const { url: signed, doc } = await signedDownload(id, download);
      return res.json({ ok: true, url: signed, doc });
    }
    if (req.method === 'POST' && action === 'upload') {
      const body = req.body || {};
      const doc = await uploadDocument({
        title: body.title,
        category: body.category,
        notes: body.notes,
        fileName: body.fileName || body.file_name,
        mimeType: body.mimeType || body.mime_type,
        fileBase64: body.fileBase64 || body.file_base64,
        userId,
      });
      return res.json({ ok: true, doc });
    }
    if (req.method === 'POST' && action === 'prepare') {
      const body = req.body || {};
      const prepared = await prepareUpload({
        title: body.title,
        category: body.category,
        notes: body.notes,
        fileName: body.fileName || body.file_name,
        mimeType: body.mimeType || body.mime_type,
        fileSize: body.fileSize || body.file_size,
        userId,
      });
      return res.json({ ok: true, ...prepared });
    }
    if (req.method === 'POST' && action === 'confirm') {
      const meta = req.body?.meta || req.body;
      const doc = await confirmUpload(meta);
      return res.json({ ok: true, doc });
    }
    if (
      (req.method === 'DELETE' || req.method === 'POST') &&
      (action === 'delete' || action === 'remove')
    ) {
      const id = url.searchParams.get('id') || req.body?.id;
      await deleteDocument(id);
      return res.json({ ok: true });
    }
    if (req.method === 'GET') {
      const docs = await listDocuments();
      return res.json({ ok: true, docs });
    }
    return res.status(400).json({ ok: false, error: 'Unknown docs action' });
  } catch (e) {
    console.error('[owner-company-docs]', e);
    return res.status(e.status || 500).json({ ok: false, error: e.message || 'error' });
  }
}

module.exports = async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const action = url.searchParams.get('action') || '';

  if (action === 'meta-public-config') {
    if (req.method !== 'GET' && req.method !== 'POST') {
      return res.status(405).json({ error: 'GET or POST only' });
    }
    return handleMetaPublicConfig(req, res);
  }

  if (action === 'meta-capi') {
    if (req.method !== 'POST') return res.status(405).json({ error: 'GET or POST only' });
    return handleMetaCapi(req, res);
  }

  if (action === 'customer-by-phone') {
    return handleCustomerByPhone(req, res);
  }

  if (action === 'owner-company-docs') {
    return handleOwnerCompanyDocs(req, res);
  }

  if (action === 'audit-logs' || action === 'audit-log') {
    return handleAuditLogs(req, res);
  }

  // Owner-authenticated product stock update
  if (action === 'set-product-stock') {
    if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
    try {
      await assertOwner(bearer(req));
      const { createClient } = require('@supabase/supabase-js');
      const service = process.env.SERVICE_ROLE || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
      if (!service) return res.status(503).json({ ok: false, error: 'SERVICE_ROLE missing' });
      const admin = createClient('https://ikryeyqrithikabwidov.supabase.co', service);
      const stockMap = (req.body && req.body.stock && typeof req.body.stock === 'object')
        ? req.body.stock
        : null;
      if (!stockMap) return res.status(400).json({ ok: false, error: 'stock map required' });
      const updated = [];
      for (const [slug, stock] of Object.entries(stockMap)) {
        const n = Number(stock);
        if (!slug || !Number.isFinite(n) || n < 0) continue;
        const { data, error } = await admin
          .from('products')
          .update({ stock: Math.round(n) })
          .eq('slug', slug)
          .select('slug,name,stock')
          .maybeSingle();
        if (error) throw error;
        if (data) updated.push(data);
      }
      return res.json({ ok: true, updated });
    } catch (e) {
      console.error('[set-product-stock]', e);
      return res.status(e.status || 500).json({ ok: false, error: e.message || 'error' });
    }
  }

  // Jumia OAuth (web app) — start + callback for refresh token
  if (
    action === 'jumia-oauth-start' ||
    action === 'jumia-oauth-callback' ||
    action === 'jumia-oauth' ||
    action === 'jumia-token-test'
  ) {
    const {
      buildAuthorizeUrl,
      exchangeAuthorizationCode,
      jumiaCreds,
      requestClientCredentialsToken,
      htmlPage,
      REDIRECT_URI,
    } = require('../lib/jumiaAuth');

    const wantsHtml = String(req.headers.accept || '').includes('text/html') || action === 'jumia-oauth-callback';

    try {
      if (action === 'jumia-token-test') {
        const probed = await requestClientCredentialsToken();
        if (wantsHtml) {
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          if (probed.ok) {
            const t = probed.token || {};
            return res.send(htmlPage(
              'Jumia Token Test',
              `<h1 class="ok">التوكن اشتغل ✓</h1>
               <p>الطريقة: <code style="min-height:auto;display:inline;padding:4px 8px">${probed.method}</code></p>
               <p>expires_in: ${t.expires_in || '—'} · في Refresh Token؟ ${t.refresh_token ? 'نعم' : 'لا'}</p>
               ${t.refresh_token ? `<p>Refresh Token (انسخه لـ Vercel: JUMIA_REFRESH_TOKEN)</p><textarea readonly onclick="this.select()">${t.refresh_token}</textarea>` : '<p>مفيش refresh_token — هنستخدم access token المتجدّد بـ client_credentials.</p>'}
               <p>Access Token (قصير):</p>
               <textarea readonly onclick="this.select()">${t.access_token || ''}</textarea>`
            ));
          }
          const meta = probed.meta || {};
          const rows = (probed.results || [])
            .map((r) => `<li><strong>${r.label}</strong>: HTTP ${r.status} — ${r.error || ''} ${r.error_description || ''}</li>`)
            .join('');
          return res.status(400).send(htmlPage(
            'Jumia Token Test',
            `<h1 class="err">مقدرناش نطلع توكن بـ ID+Secret</h1>
             <p>جوميا قالت المطلوب ID + Secret بس — والسيرفر بيرجع <code style="min-height:auto;display:inline;padding:4px 8px">invalid_client</code> وده عادة يعني الـ Secret مش مطابق لـ ID.</p>
             <ul style="line-height:1.8">${rows}</ul>
             <p>التشخيص (من غير كشف الـ Secret):</p>
             <ul style="line-height:1.8">
               <li>Client ID يبدأ بـ: <code style="min-height:auto;display:inline;padding:4px 8px">${meta.client_id_prefix || '—'}…</code> (طول ${meta.client_id_len || 0})</li>
               <li>Secret طول: <strong>${meta.client_secret_len || 0}</strong> · آخر 4: <code style="min-height:auto;display:inline;padding:4px 8px">${meta.client_secret_suffix || '—'}</code></li>
             </ul>
             <p>ارجع لأيقونة القفل في تطبيق <strong>montana</strong> وانسخ الـ Secret من جديد كامل، والصقه في Vercel في <code style="min-height:auto;display:inline;padding:4px 8px">JUMIA_CLIENT_SECRET</code> على Production.</p>`
          ));
        }
        return res.status(probed.ok ? 200 : 400).json({
          ok: probed.ok,
          method: probed.method || null,
          has_access_token: !!probed.token?.access_token,
          has_refresh_token: !!probed.token?.refresh_token,
          results: probed.results,
          meta: probed.meta || null,
        });
      }

      const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      const code = url.searchParams.get('code');
      const errQ = url.searchParams.get('error');
      const errDesc = url.searchParams.get('error_description');

      if (errQ) {
        const msg = errDesc || errQ;
        if (wantsHtml) {
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          return res.status(400).send(htmlPage('Jumia OAuth', `<h1 class="err">فشل التفويض</h1><p>${msg}</p>`));
        }
        return res.status(400).json({ ok: false, error: msg });
      }

      if (code || action === 'jumia-oauth-callback') {
        if (!code) {
          // Landing without code: Jumia has no public authorize URL — guide in-UI flow.
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          return res.send(htmlPage(
            'Jumia OAuth',
            `<h1>ربط جوميا بمونتانيا</h1>
             <p>في شاشة جوميا غالبًا <strong>مفيش زر تفويض</strong> ظاهر للبائع.</p>
             <p>جرّب الاختبار المباشر (ID + Secret من غير زر):</p>
             <a class="btn" href="/api/integrations-status?action=jumia-token-test">اختبار توكن جوميا الآن</a>
             <p style="margin-top:18px">Redirect المسجّل (لو جوميا رجّعت code لاحقًا):</p>
             <code>${REDIRECT_URI}</code>
             <p style="font-size:13px;color:#666;margin-top:14px">Client ID في Vercel:
               ${jumiaCreds().clientId ? jumiaCreds().clientId.slice(0, 8) + '…' : '<span class="err">مش موجود</span>'}
               · Secret: ${jumiaCreds().clientSecret ? 'موجود' : '<span class="err">مش موجود</span>'}
             </p>`
          ));
        }
        const tokens = await exchangeAuthorizationCode(code);
        const refresh = tokens.refresh_token || '';
        const access = tokens.access_token || '';
        if (wantsHtml) {
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          return res.send(htmlPage(
            'Jumia Token',
            `<h1 class="ok">تم التفويض ✓</h1>
             <p>انسخ <strong>Refresh Token</strong> وحطه في Vercel باسم <code style="min-height:auto;display:inline;padding:4px 8px">JUMIA_REFRESH_TOKEN</code> ثم احذف هذه الصفحة من التاريخ.</p>
             <p>Refresh Token:</p>
             <textarea readonly onclick="this.select()">${refresh || '(لم يُرجع refresh_token — ابعت سكرين لـ JSON)'}</textarea>
             <p style="margin-top:16px">Access Token (قصير العمر — مش محتاج تحفظه):</p>
             <textarea readonly onclick="this.select()">${access || ''}</textarea>
             <p style="font-size:13px;color:#666">expires_in: ${tokens.expires_in || '—'} · token_type: ${tokens.token_type || '—'}</p>
             <a class="btn" href="/owner.html">رجوع للوحة المالك</a>`
          ));
        }
        return res.json({
          ok: true,
          has_refresh_token: !!refresh,
          expires_in: tokens.expires_in || null,
          token_type: tokens.token_type || null,
          refresh_token: url.searchParams.get('reveal') === '1' ? refresh : undefined,
        });
      }

      // start
      const creds = jumiaCreds();
      if (creds.authUrl) {
        const auth = buildAuthorizeUrl('montana');
        if (wantsHtml || url.searchParams.get('redirect') === '1') {
          res.writeHead(302, { Location: auth });
          return res.end();
        }
        return res.json({
          ok: true,
          authorize_url: auth,
          redirect_uri: creds.redirectUri,
          has_client_id: !!creds.clientId,
          has_client_secret: !!creds.clientSecret,
        });
      }

      // Default: Jumia has no public authorize route — guide + token test.
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.send(htmlPage(
        'Jumia OAuth',
        `<h1>تفويض جوميا</h1>
         <p>مفيش زر تفويض في واجهة جوميا عند معظم الحسابات — جرّب الاختبار المباشر:</p>
         <a class="btn" href="/api/integrations-status?action=jumia-token-test">اختبار توكن جوميا الآن</a>
         <p style="margin-top:16px;font-size:13px;color:#666">Client ID: ${(creds.clientId || '').slice(0, 8) || '—'}… · Secret: ${creds.clientSecret ? 'موجود' : 'مش موجود'}</p>`
      ));
    } catch (e) {
      console.error('[jumia-oauth]', e);
      if (wantsHtml) {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        return res.status(e.status || 500).send(htmlPage(
          'Jumia OAuth Error',
          `<h1 class="err">حصل خطأ</h1><p>${e.message || 'error'}</p>
           <p>تأكد إن Client ID/Secret في Vercel هم بتوع <strong>montana2</strong> أو <strong>montana</strong> (التفويض الذاتي)، والـ Redirect URI مطابق تمامًا لو استخدمت تطبيق ويب.</p>
           <a class="btn" href="/api/integrations-status?action=jumia-token-test">اختبار التوكن</a>`
        ));
      }
      return res.status(e.status || 500).json({ ok: false, error: e.message || 'error' });
    }
  }

  // Jumia orders (owner + store admin)
  if (
    action === 'jumia-orders' ||
    action === 'jumia-shops' ||
    action === 'jumia-ready-to-ship' ||
    action === 'jumia-shipment-providers' ||
    action === 'jumia-shipping-label'
  ) {
    try {
      const {
        assertJumiaViewer,
        listJumiaOrders,
        listJumiaShops,
        getJumiaOrderItems,
        setJumiaReadyToShip,
        packAndSetJumiaReadyToShip,
        listJumiaShipmentProviders,
        getJumiaShippingLabel,
      } = require('../lib/jumiaClient');
      await assertJumiaViewer(bearer(req));
      const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

      if (action === 'jumia-shops') {
        const shops = await listJumiaShops();
        return res.json({ ok: true, shops });
      }

      if (action === 'jumia-shipment-providers') {
        const itemId = url.searchParams.get('order_item_id');
        if (!itemId) return res.status(400).json({ ok: false, error: 'order_item_id required' });
        const providers = await listJumiaShipmentProviders([itemId]);
        return res.json({ ok: true, providers });
      }

      if (action === 'jumia-ready-to-ship') {
        const orderId = url.searchParams.get('order_id') || req.body?.order_id || req.body?.orderId;
        let itemIds = req.body?.orderItemIds || req.body?.item_ids;
        if (!itemIds || !itemIds.length) {
          if (!orderId) return res.status(400).json({ ok: false, error: 'order_id or orderItemIds required' });
          const rawItems = await getJumiaOrderItems([orderId]);
          itemIds = [];
          for (const r of rawItems) {
            const list = Array.isArray(r.items) ? r.items : [r];
            for (const it of list) {
              const id = it.id || it.orderItemId || it.order_item_id;
              if (id) itemIds.push(id);
            }
          }
        }
        if (!itemIds.length) return res.status(400).json({ ok: false, error: 'No order items found for this order' });
        const result = await packAndSetJumiaReadyToShip(itemIds);
        return res.json({ ok: true, result });
      }

      if (action === 'jumia-shipping-label') {
        const orderId = url.searchParams.get('order_id') || req.body?.order_id || req.body?.orderId;
        let itemIds = req.body?.orderItemIds || req.body?.item_ids;
        if (!itemIds || !itemIds.length) {
          if (!orderId) return res.status(400).json({ ok: false, error: 'order_id or orderItemIds required' });
          const rawItems = await getJumiaOrderItems([orderId]);
          itemIds = [];
          for (const r of rawItems) {
            const list = Array.isArray(r.items) ? r.items : [r];
            for (const it of list) {
              const id = it.id || it.orderItemId || it.order_item_id;
              if (id) itemIds.push(id);
            }
          }
        }
        if (!itemIds.length) return res.status(400).json({ ok: false, error: 'No order items found for this order' });
        const result = await getJumiaShippingLabel(itemIds);
        return res.json({ ok: true, result });
      }

      const days = Number(url.searchParams.get('days') || req.body?.days || 30);
      const size = Number(url.searchParams.get('size') || req.body?.size || 50);
      const status = url.searchParams.get('status') || req.body?.status || '';
      const country = url.searchParams.get('country') || req.body?.country || '';
      const shopId = url.searchParams.get('shop_id') || req.body?.shop_id || '';
      const token = url.searchParams.get('token') || req.body?.token || '';
      const withItems = String(url.searchParams.get('items') || '1') !== '0';

      const result = await listJumiaOrders({ days, size, status, country, shopId, token });
      if (withItems && result.orders.length) {
        try {
          const ids = result.orders.map((o) => o.id).slice(0, 30);
          const rawItems = await getJumiaOrderItems(ids);
          const byOrder = new Map();
          for (const it of rawItems) {
            const oid = String(it.orderId || it.order_id || it.orderNumber || '');
            if (!byOrder.has(oid)) byOrder.set(oid, []);
            const subItems = Array.isArray(it.items) ? it.items : [it];
            for (const sub of subItems) {
              byOrder.get(oid).push({
                id: sub.id,
                name: sub.product?.name || sub.name || sub.title,
                sku: sub.product?.sellerSku || sub.sellerSku || sub.sku,
                status: sub.status,
                price: sub.itemPriceLocal || sub.itemPrice,
                shippingAddress: sub.shippingAddress,
                trackingNumber: sub.trackingNumber,
              });
            }
          }
          result.orders = result.orders.map((o) => ({
            ...o,
            items: byOrder.get(String(o.id)) || [],
          }));
        } catch (e) {
          result.items_error = e.message;
        }
      }
      return res.json({ ok: true, ...result });
    } catch (e) {
      console.error('[jumia-orders]', e);
      return res.status(e.status || 500).json({ ok: false, error: e.message || 'error' });
    }
  }

  // Jumia inventory sync
  if (
    action === 'jumia-stock' ||
    action === 'jumia-stock-compare' ||
    action === 'jumia-stock-push' ||
    action === 'jumia-sku-map' ||
    action === 'jumia-feed'
  ) {
    try {
      const { assertJumiaViewer } = require('../lib/jumiaClient');
      const {
        compareInventory,
        pushMontanaStockToJumia,
        getSkuMap,
        saveSkuMap,
        getJumiaFeed,
      } = require('../lib/jumiaStock');
      const { userId } = await assertJumiaViewer(bearer(req));
      const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

      if (action === 'jumia-feed') {
        const feedId = url.searchParams.get('id') || req.body?.feedId || req.body?.id;
        const feed = await getJumiaFeed(feedId);
        return res.json({ ok: true, feed });
      }

      if (action === 'jumia-sku-map') {
        if (req.method === 'GET') {
          const map = await getSkuMap();
          return res.json({ ok: true, ...map });
        }
        if (req.method === 'POST') {
          const map = await saveSkuMap(req.body?.mappings || req.body || [], userId);
          return res.json({ ok: true, ...map });
        }
        return res.status(405).json({ ok: false, error: 'GET or POST' });
      }

      if (action === 'jumia-stock-push' && (req.method === 'POST' || req.method === 'GET')) {
        const slugsParam = url.searchParams.get('slugs') || '';
        const bodySlugs = req.body?.slugs;
        const slugs = Array.isArray(bodySlugs)
          ? bodySlugs
          : slugsParam
            ? slugsParam.split(',').map((s) => s.trim()).filter(Boolean)
            : null;
        const onlyMismatched =
          req.body?.onlyMismatched != null
            ? !!req.body.onlyMismatched
            : String(url.searchParams.get('all') || '') !== '1';
        const result = await pushMontanaStockToJumia({ slugs, onlyMismatched });
        return res.json(result);
      }

      // compare (default)
      const cmp = await compareInventory();
      return res.json({ ok: true, ...cmp });
    } catch (e) {
      console.error('[jumia-stock]', e);
      return res.status(e.status || 500).json({ ok: false, error: e.message || 'error' });
    }
  }

  // Montaña Ads Brain — Marketing intelligence, delivered orders truth & tracking audit
  if (
    action === 'marketing-dashboard' ||
    action === 'marketing-token-test' ||
    action === 'marketing-tracking-audit' ||
    action === 'marketing-campaigns-list' ||
    action === 'marketing-campaign-toggle' ||
    action === 'marketing-ai-analysis'
  ) {
    try {
      const {
        getMarketingDashboardData,
        auditTrackingHealth,
        testMetaConnection,
        listMetaCampaigns,
        toggleCampaignStatus,
        analyzeMarketingWithAi,
      } = require('../lib/marketingBrain');

      const authHeader = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');

      if (action === 'marketing-campaigns-list') {
        const resData = await listMetaCampaigns(authHeader);
        return res.json(resData);
      }

      if (action === 'marketing-campaign-toggle') {
        const campaignId = req.body?.campaignId || url.searchParams.get('campaignId');
        const status = req.body?.status || url.searchParams.get('status');
        const resData = await toggleCampaignStatus(campaignId, status, authHeader);
        return res.json(resData);
      }

      if (action === 'marketing-ai-analysis') {
        const resData = await analyzeMarketingWithAi(authHeader);
        return res.json(resData);
      }

      if (action === 'marketing-token-test') {
        const token = req.body?.token || req.query?.token;
        const resData = await testMetaConnection(token, authHeader);
        return res.json(resData);
      }

      if (action === 'marketing-tracking-audit') {
        const audit = await auditTrackingHealth(authHeader);
        return res.json({ ok: true, audit });
      }

      const data = await getMarketingDashboardData(authHeader);
      return res.json(data);
    } catch (e) {
      console.error('[marketing-brain]', e);
      return res.status(500).json({ ok: false, error: e.message || 'error' });
    }
  }

  // Bosta E-Wallet Balance, Payout Schedules & Telegram Alerts
  if (action === 'bosta-finance' || action === 'bosta-record-payout') {
    try {
      const { getBostaFinanceSummary, recordBostaPayout } = require('../lib/bostaFinance');
      const authHeader = req.headers.authorization?.replace(/^Bearer\s+/i, '') || '';

      if (action === 'bosta-record-payout') {
        const body = req.body || {};
        const result = await recordBostaPayout({
          amount: body.amount,
          bankName: body.bankName,
          referenceNumber: body.referenceNumber,
          notes: body.notes,
          bearerToken: authHeader,
        });
        return res.json(result);
      }

      const summary = await getBostaFinanceSummary(authHeader);
      return res.json(summary);
    } catch (e) {
      console.error('[bosta-finance]', e);
      return res.status(500).json({ ok: false, error: e.message || 'error' });
    }
  }

  // Monthly Accounting & Month-End Closing
  if (
    action === 'accounting-summary' ||
    action === 'accounting-save' ||
    action === 'accounting-close' ||
    action === 'accounting-reopen'
  ) {
    try {
      const token = bearer(req);
      await assertOwner(token);
      const {
        getMonthlyAccountingSummary,
        saveMonthlyAccountingExpenses,
        closeMonthlyAccounting,
        reopenMonthlyAccounting,
      } = require('../lib/accounting');
      const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      const month = url.searchParams.get('month') || req.body?.month || '';

      if (action === 'accounting-save') {
        if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only' });
        const result = await saveMonthlyAccountingExpenses(month, req.body?.expenses || {}, token);
        return res.json(result);
      }
      if (action === 'accounting-close') {
        if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only' });
        const result = await closeMonthlyAccounting(month, req.body?.expenses || {}, token);
        return res.json(result);
      }
      if (action === 'accounting-reopen') {
        if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only' });
        const result = await reopenMonthlyAccounting(month, token);
        return res.json(result);
      }
      const summary = await getMonthlyAccountingSummary(month, token);
      return res.json(summary);
    } catch (e) {
      console.error('[accounting]', e);
      return res.status(e.status || 500).json({ ok: false, error: e.message || 'Accounting error' });
    }
  }

  // Montaña AI Bot Live Inspector & Correction Trainer & Customer Follow-Up
  if (
    action === 'bot-conversations-list' ||
    action === 'bot-conversation-detail' ||
    action === 'bot-corrections-list' ||
    action === 'bot-correction-save' ||
    action === 'bot-correction-delete' ||
    action === 'bot-pause-toggle' ||
    action === 'bot-ai-deep-scan' ||
    action === 'customer-followup-preview' ||
    action === 'customer-followup-send' ||
    action === 'customer-followup-batch'
  ) {
    try {
      if (action === 'customer-followup-preview') {
        const { getFollowupCandidates } = require('../lib/customerFollowup');
        const limit = Number(url.searchParams.get('limit') || req.body?.limit || 20);
        const resData = await getFollowupCandidates({ limit });
        return res.json(resData);
      }

      if (action === 'customer-followup-send') {
        const { sendFollowupToCandidate } = require('../lib/customerFollowup');
        const { contactId, channel, messageText } = req.body || {};
        const resData = await sendFollowupToCandidate({ contactId, channel, messageText });
        return res.json(resData);
      }

      if (action === 'customer-followup-batch') {
        const { runAutoFollowups } = require('../lib/customerFollowup');
        const limit = Number(url.searchParams.get('limit') || req.body?.limit || 15);
        const dryRun = req.body?.dryRun === true || url.searchParams.get('dryRun') === 'true';
        const resData = await runAutoFollowups({ limit, dryRun });
        return res.json(resData);
      }

      const {
        listBotConversations,
        getBotConversationDetail,
        getBotLearnedRules,
        saveBotCorrection,
        deleteBotCorrection,
        scanAndAnalyzeRecentConversations,
      } = require('../lib/botMonitor');

      if (action === 'bot-ai-deep-scan') {
        const count = Number(url.searchParams.get('count') || req.body?.count || 20);
        const resData = await scanAndAnalyzeRecentConversations({ count });
        return res.json(resData);
      }

      if (action === 'bot-conversations-list') {
        const limit = Number(url.searchParams.get('limit') || req.body?.limit || 50);
        const channel = url.searchParams.get('channel') || req.body?.channel || '';
        const search = url.searchParams.get('search') || req.body?.search || '';
        const resData = await listBotConversations({ limit, channel, search });
        return res.json(resData);
      }

      if (action === 'bot-conversation-detail') {
        const sid = url.searchParams.get('sessionId') || req.body?.sessionId || '';
        const resData = await getBotConversationDetail(sid);
        return res.json(resData);
      }

      if (action === 'bot-corrections-list') {
        const resData = await getBotLearnedRules();
        return res.json(resData);
      }

      if (action === 'bot-correction-save') {
        const payload = req.body || {};
        const resData = await saveBotCorrection(payload);
        return res.json(resData);
      }

      if (action === 'bot-correction-delete') {
        const ruleId = url.searchParams.get('ruleId') || req.body?.ruleId || '';
        const resData = await deleteBotCorrection(ruleId);
        return res.json(resData);
      }

      if (action === 'bot-pause-toggle') {
        const { pauseBotForSession, resumeBotForSession } = require('../lib/chatEngine');
        const sid = req.body?.sessionId || url.searchParams.get('sessionId');
        const pause = !!req.body?.pause;
        if (pause) {
          await pauseBotForSession(sid);
        } else {
          await resumeBotForSession(sid);
        }
        return res.json({ ok: true, paused: pause });
      }
    } catch (e) {
      console.error('[bot-monitor-api]', e);
      return res.status(500).json({ ok: false, error: e.message || 'error' });
    }
  }

  // Facebook & Instagram Comments Management
  if (
    action === 'fb-comments-list' ||
    action === 'fb-comment-reply' ||
    action === 'fb-comment-status' ||
    action === 'fb-comments-sync'
  ) {
    try {
      const {
        listComments,
        replyToComment,
        updateCommentStatus,
        syncLatestCommentsFromFacebook,
      } = require('../lib/facebookComments');

      if (action === 'fb-comments-list') {
        const status = url.searchParams.get('status') || req.body?.status || 'all';
        const limit = Number(url.searchParams.get('limit') || req.body?.limit || 50);
        const offset = Number(url.searchParams.get('offset') || req.body?.offset || 0);
        const search = url.searchParams.get('search') || req.body?.search || '';
        const data = await listComments({ status, limit, offset, search });
        return res.json({ ok: true, ...data });
      }

      if (action === 'fb-comment-reply') {
        if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only' });
        const { commentId, replyText, repliedBy, replyType } = req.body || {};
        const updated = await replyToComment({ commentId, replyText, repliedBy, replyType });
        return res.json({ ok: true, comment: updated });
      }

      if (action === 'fb-comment-status') {
        if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only' });
        const { commentId, status: newStatus, repliedBy } = req.body || {};
        const updated = await updateCommentStatus({ commentId, status: newStatus, repliedBy });
        return res.json({ ok: true, comment: updated });
      }

      if (action === 'fb-comments-sync') {
        const postsLimit = Number(url.searchParams.get('postsLimit') || req.body?.postsLimit || 10);
        const result = await syncLatestCommentsFromFacebook(postsLimit);
        return res.json(result);
      }
    } catch (e) {
      console.error('[fb-comments-api]', e);
      return res.status(500).json({ ok: false, error: e.message || 'error' });
    }
  }

  // Amazon SP-API (Egypt) — token test + orders + inventory + listing optimization
  if (
    action === 'amazon-token-test' ||
    action === 'amazon-orders' ||
    action === 'amazon-marketplaces' ||
    action === 'amazon-stock' ||
    action === 'amazon-stock-compare' ||
    action === 'amazon-stock-push' ||
    action === 'amazon-sku-map' ||
    action === 'amazon-listing-details' ||
    action === 'amazon-listing-patch' ||
    action === 'amazon-listing-put' ||
    action === 'amazon-fba-inventory' ||
    action === 'amazon-aplus-list' ||
    action === 'amazon-aplus-create' ||
    action === 'amazon-aplus-update' ||
    action === 'amazon-aplus-bind' ||
    action === 'amazon-aplus-submit' ||
    action === 'amazon-catalog-search' ||
    action === 'amazon-order-items' ||
    action === 'amazon-easyship-slots' ||
    action === 'amazon-easyship-schedule' ||
    action === 'amazon-easyship-label'
  ) {
    try {
      const {
        assertAmazonViewer,
        listAmazonOrders,
        getAmazonOrderItems,
        getEasyShipTimeSlots,
        scheduleEasyShipPackage,
        getEasyShipLabelDocument,
        listAmazonMarketplaces,
        testAmazonConnection,
        amazonCreds,
        getAmazonListingDetails,
        patchAmazonListingAttributes,
        putAmazonListingItem,
        listAmazonFbaInventory,
        listAplusDocuments,
        createAplusDocument,
        updateAplusDocument,
        bindAplusAsins,
        submitAplusApproval,
        searchCatalogItems,
      } = require('../lib/amazonClient');

      if (action === 'amazon-token-test') {
        const token = bearer(req);
        if (token) await assertAmazonViewer(token);
        const result = await testAmazonConnection();
        const c = amazonCreds();
        return res.json({
          ...result,
          marketplace_id: c.marketplaceId,
          api_base: c.apiBase,
          has_client_id: !!c.clientId,
          has_client_secret: !!c.clientSecret,
          has_refresh_token: !!c.refreshToken,
        });
      }

      const { userId } = await assertAmazonViewer(bearer(req));

      if (action === 'amazon-marketplaces') {
        const marketplaces = await listAmazonMarketplaces();
        return res.json({ ok: true, marketplaces });
      }

      if (action === 'amazon-sku-map') {
        const { getSkuMap, saveSkuMap } = require('../lib/amazonStock');
        const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
        if (req.method === 'GET') {
          const map = await getSkuMap();
          return res.json({ ok: true, ...map });
        }
        if (req.method === 'POST') {
          const map = await saveSkuMap(req.body?.mappings || req.body || [], userId);
          return res.json({ ok: true, ...map });
        }
        return res.status(405).json({ ok: false, error: 'GET or POST' });
      }

      if (action === 'amazon-listing-details') {
        const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
        const sku = url.searchParams.get('sku') || req.body?.sku;
        if (!sku) return res.status(400).json({ ok: false, error: 'sku is required' });
        const details = await getAmazonListingDetails(sku);
        return res.json({ ok: true, details });
      }

      if (action === 'amazon-listing-patch') {
        if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only' });
        const { sku, productType = 'PRODUCT', patches = [] } = req.body || {};
        if (!sku || !Array.isArray(patches) || !patches.length) {
          return res.status(400).json({ ok: false, error: 'sku and patches array required' });
        }
        const result = await patchAmazonListingAttributes({ sellerSku: sku, productType, patches });
        return res.json({ ok: true, result });
      }

      if (action === 'amazon-listing-put') {
        if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only' });
        const { sku, productType = 'PRODUCT', attributes = {}, requirements = 'LISTING' } = req.body || {};
        if (!sku || !attributes) return res.status(400).json({ ok: false, error: 'sku and attributes required' });
        const result = await putAmazonListingItem({ sellerSku: sku, productType, attributes, requirements });
        return res.json({ ok: true, result });
      }

      if (action === 'amazon-fba-inventory') {
        const inventory = await listAmazonFbaInventory();
        return res.json({ ok: true, inventory });
      }

      if (action === 'amazon-aplus-list') {
        const docs = await listAplusDocuments();
        return res.json({ ok: true, docs });
      }

      if (action === 'amazon-aplus-create') {
        if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only' });
        const result = await createAplusDocument(req.body);
        return res.json({ ok: true, result });
      }

      if (action === 'amazon-aplus-update') {
        if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only' });
        const { contentReferenceKey, docPayload } = req.body || {};
        if (!contentReferenceKey || !docPayload) {
          return res.status(400).json({ ok: false, error: 'contentReferenceKey and docPayload required' });
        }
        const result = await updateAplusDocument({ contentReferenceKey, docPayload });
        return res.json({ ok: true, result });
      }

      if (action === 'amazon-aplus-bind') {
        if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only' });
        const { contentReferenceKey, asinSet } = req.body || {};
        if (!contentReferenceKey || !Array.isArray(asinSet)) {
          return res.status(400).json({ ok: false, error: 'contentReferenceKey and asinSet required' });
        }
        const result = await bindAplusAsins({ contentReferenceKey, asinSet });
        return res.json({ ok: true, result });
      }

      if (action === 'amazon-aplus-submit') {
        if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only' });
        const { contentReferenceKey } = req.body || {};
        if (!contentReferenceKey) {
          return res.status(400).json({ ok: false, error: 'contentReferenceKey required' });
        }
        const result = await submitAplusApproval({ contentReferenceKey });
        return res.json({ ok: true, result });
      }

      if (action === 'amazon-order-items') {
        const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
        const orderId = url.searchParams.get('orderId') || req.body?.orderId;
        const items = await getAmazonOrderItems(orderId);
        return res.json({ ok: true, orderId, items });
      }

      if (action === 'amazon-easyship-slots') {
        const result = await getEasyShipTimeSlots(req.body || {});
        return res.json({ ok: true, result });
      }

      if (action === 'amazon-easyship-schedule') {
        const result = await scheduleEasyShipPackage(req.body || {});
        return res.json({ ok: true, result });
      }

      if (action === 'amazon-easyship-label') {
        const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
        const orderId = url.searchParams.get('orderId') || req.body?.orderId;
        const result = await getEasyShipLabelDocument({ amazonOrderId: orderId });
        return res.json({ ok: true, ...result });
      }

      if (action === 'amazon-catalog-search') {
        const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
        const q = url.searchParams.get('q') || 'Montana';
        const result = await searchCatalogItems(q);
        return res.json({ ok: true, result });
      }

      if (action === 'amazon-stock' || action === 'amazon-stock-compare' || action === 'amazon-stock-push') {
        const {
          compareInventory,
          pushMontanaStockToAmazon,
        } = require('../lib/amazonStock');
        const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

        if (action === 'amazon-stock-push' && (req.method === 'POST' || req.method === 'GET')) {
          const slugsParam = url.searchParams.get('slugs') || '';
          const bodySlugs = req.body?.slugs;
          const slugs = Array.isArray(bodySlugs)
            ? bodySlugs
            : slugsParam
              ? slugsParam.split(',').map((s) => s.trim()).filter(Boolean)
              : null;
          const onlyMismatched =
            req.body?.onlyMismatched != null
              ? !!req.body.onlyMismatched
              : String(url.searchParams.get('all') || '') !== '1';
          const result = await pushMontanaStockToAmazon({ slugs, onlyMismatched });
          return res.json(result);
        }

        const cmp = await compareInventory();
        return res.json({ ok: true, ...cmp });
      }

      const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      const days = Number(url.searchParams.get('days') || req.body?.days || 30);
      const size = Number(url.searchParams.get('size') || req.body?.size || 50);
      const marketplaceId =
        url.searchParams.get('marketplace_id') || req.body?.marketplace_id || '';
      const result = await listAmazonOrders({ days, maxResults: size, marketplaceId });
      return res.json({ ok: true, ...result });
    } catch (e) {
      console.error('[amazon]', e);
      return res.status(e.status || 500).json({ ok: false, error: e.message || 'error' });
    }
  }

  if (req.method !== 'GET') return res.status(405).json({ error: 'GET only' });

  // ?telegram=listen / =restore — park the webhook while hunting for the chat
  // id. With a webhook active Telegram hands every update straight to it and
  // getUpdates stays empty, so a message can arrive and leave no trace we can
  // read back. Parking it makes updates queue up where whoami can see them.
  if (req.query?.telegram === 'listen' || req.query?.telegram === 'restore') {
    const token = process.env.TELEGRAM_BOT_TOKEN;
    if (!token) return res.json({ configured: false });
    const call = async (method, body) => {
      const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body || {}),
      });
      return r.json();
    };
    if (req.query.telegram === 'listen') {
      await call('deleteWebhook', { drop_pending_updates: false });
      return res.json({ webhook: 'parked', next: 'send /start to the bot, then call ?telegram=whoami' });
    }
    const url = `${process.env.PUBLIC_SITE_URL || 'https://www.montana.com.eg'}/api/telegram-webhook`;
    await call('setWebhook', { url, allowed_updates: ['callback_query', 'message'], drop_pending_updates: false });
    return res.json({ webhook: 'restored', url });
  }

  // ?telegram=whoami — recover the real chat id. getUpdates is refused while a
  // webhook is set, so the webhook is lifted for the length of this call and
  // put straight back. Pending updates are kept, never dropped.
  if (req.query?.telegram === 'whoami') {
    const token = process.env.TELEGRAM_BOT_TOKEN;
    if (!token) return res.json({ configured: false });
    const call = async (method, body) => {
      try {
        const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body || {}),
        });
        return await r.json();
      } catch (e) { return { ok: false, description: String(e.message || e) }; }
    };
    const previous = await call('getWebhookInfo');
    const hookUrl = previous?.result?.url || null;
    await call('deleteWebhook', { drop_pending_updates: false });
    const updates = await call('getUpdates', { limit: 20, timeout: 0 });
    if (hookUrl) {
      await call('setWebhook', {
        url: hookUrl,
        allowed_updates: ['callback_query', 'message'],
        drop_pending_updates: false,
      });
    }
    const chats = [];
    for (const u of (updates?.result || [])) {
      const c = u.message?.chat || u.my_chat_member?.chat || u.channel_post?.chat;
      if (!c) continue;
      if (chats.some((x) => String(x.id) === String(c.id))) continue;
      chats.push({
        id: c.id,
        type: c.type,
        name: c.title || [c.first_name, c.last_name].filter(Boolean).join(' ') || c.username || null,
        lastText: String(u.message?.text || '').slice(0, 40) || null,
      });
    }
    return res.json({
      configuredChatId: process.env.TELEGRAM_CHAT_ID || null,
      chatsThatMessagedTheBot: chats,
      updatesSeen: (updates?.result || []).length,
      webhookRestored: !!hookUrl,
      note: chats.length
        ? 'Set TELEGRAM_CHAT_ID to the id you want order alerts in.'
        : 'No messages have reached this bot. Send /start to it, then call this again.',
    });
  }

  // ?action=pharmacy-last-month — non-PII aggregate of pharmacy invoices & dispensed items for last month
  if (req.query?.action === 'pharmacy-last-month') {
    const { createClient } = require('@supabase/supabase-js');
    const sbUrl = process.env.SUPABASE_URL || 'https://ikryeyqrithikabwidov.supabase.co';
    const sbKey = process.env.SERVICE_ROLE || process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;
    const sb = (sbUrl && sbKey) ? createClient(sbUrl, sbKey) : null;
    if (!sb) return res.status(500).json({ ok: false, error: 'Missing service role' });

    const now = new Date();
    const firstOfThisMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const firstOfLastMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
    const lastOfLastMonth = new Date(firstOfThisMonth.getTime() - 1);
    const startDate = firstOfLastMonth.toISOString().slice(0, 10);
    const endDate = lastOfLastMonth.toISOString().slice(0, 10);

    const { data: invoices, error } = await sb
      .from('crm_pharmacy_invoices')
      .select('invoice_number, invoice_date, status, line_items, subtotal, total, amount_paid, payment_type')
      .gte('invoice_date', startDate)
      .lte('invoice_date', endDate)
      .neq('status', 'cancelled')
      .order('invoice_date', { ascending: false });

    if (error) return res.status(500).json({ ok: false, error: error.message });

    const byProduct = {};
    let totalSales = 0;
    let totalPaid = 0;
    let totalUnits = 0;
    let totalBonus = 0;

    for (const inv of (invoices || [])) {
      totalSales += Number(inv.total || 0);
      totalPaid += Number(inv.amount_paid || 0);
      const items = Array.isArray(inv.line_items) ? inv.line_items : [];
      for (const it of items) {
        const key = String(it.name || it.sku || 'صنف غير مسمى').trim();
        const qty = Number(it.qty || it.quantity || 0);
        const bonus = Number(it.bonus_qty || it.bonus || 0);
        const lineTotal = Number(it.line_total || (qty * Number(it.unit_price || 0)) || 0);
        if (!byProduct[key]) byProduct[key] = { name: key, sku: it.sku || null, qty: 0, bonus: 0, totalAmount: 0 };
        byProduct[key].qty += qty;
        byProduct[key].bonus += bonus;
        byProduct[key].totalAmount += lineTotal;
        totalUnits += qty;
        totalBonus += bonus;
      }
    }

    const { count: allPharmCount } = await sb
      .from('crm_pharmacy_invoices')
      .select('id', { count: 'exact', head: true });
    const { data: latestPharm } = await sb
      .from('crm_pharmacy_invoices')
      .select('invoice_date')
      .order('invoice_date', { ascending: false })
      .limit(1);

    const { data: storeInvoices } = await sb
      .from('invoices')
      .select('*')
      .gte('created_at', `${startDate}T00:00:00Z`)
      .lte('created_at', `${endDate}T23:59:59Z`);

    const crmInvoicesNov = (storeInvoices || []).filter(i => i.source === 'doctor' || i.source === 'pharmacy' || i.source === 'crm');
    const storeInvByProd = {};
    for (const inv of crmInvoicesNov) {
      const items = Array.isArray(inv.items) ? inv.items : (Array.isArray(inv.line_items) ? inv.line_items : []);
      for (const it of items) {
        const k = String(it.name || it.sku || 'صنف').trim();
        const q = Number(it.qty || it.quantity || 0);
        if (!storeInvByProd[k]) storeInvByProd[k] = { name: k, qty: 0 };
        storeInvByProd[k].qty += q;
      }
    }

    const { count: visitsNovCount } = await sb
      .from('crm_visits')
      .select('id', { count: 'exact', head: true })
      .gte('visited_at', `${startDate}T00:00:00Z`)
      .lte('visited_at', `${endDate}T23:59:59Z`);

    return res.json({
      ok: true,
      period: { startDate, endDate },
      invoicesCount: (invoices || []).length,
      allPharmacyInvoicesCount: allPharmCount ?? null,
      latestPharmacyInvoiceDate: latestPharm?.[0]?.invoice_date || null,
      totalSales: Math.round(totalSales),
      totalPaid: Math.round(totalPaid),
      totalUnits,
      totalBonus,
      products: Object.values(byProduct).sort((a, b) => (b.qty + b.bonus) - (a.qty + a.bonus)),
      crmStoreInvoicesNovCount: crmInvoicesNov.length,
      crmStoreInvoicesNovProducts: Object.values(storeInvByProd),
      visitsNovCount: visitsNovCount ?? null,
    });
  }

  // ?action=chat-stats — non-PII aggregate counts of sessions & user messages by channel
  if (req.query?.action === 'chat-stats') {
    const { createClient } = require('@supabase/supabase-js');
    const sbUrl = process.env.SUPABASE_URL || 'https://ikryeyqrithikabwidov.supabase.co';
    const sbKey = process.env.SERVICE_ROLE || process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;
    const sb = (sbUrl && sbKey) ? createClient(sbUrl, sbKey) : null;
    if (!sb) return res.status(500).json({ ok: false, error: 'Missing service role' });

    const { data: rows, error } = await sb
      .from('chat_bot_sessions')
      .select('*')
      .order('updated_at', { ascending: false })
      .limit(2000);
    if (error) return res.status(500).json({ ok: false, error: error.message });

    const now = Date.now();
    const dayAgo = now - 24 * 60 * 60 * 1000;
    const weekAgo = now - 7 * 24 * 60 * 60 * 1000;
    const initBucket = () => ({ messenger: 0, instagram: 0, whatsapp: 0, web: 0, total: 0 });
    const stats = {
      sessionsAll: initBucket(),
      messagesAll: initBucket(),
      botRepliesAll: initBucket(),
      sessions24h: initBucket(),
      messages24h: initBucket(),
      botReplies24h: initBucket(),
      unanswered24h: initBucket(),
      pausedAll: initBucket(),
      sessions7d: initBucket(),
      messages7d: initBucket(),
      botReplies7d: initBucket(),
    };

    for (const r of (rows || [])) {
      const sid = String(r.session_id || '');
      if (/(^|:)(eval[-_]|test[-_])/i.test(sid)) continue;
      let ch = 'web';
      if (sid.startsWith('instagram:')) ch = 'instagram';
      else if (sid.startsWith('whatsapp:')) ch = 'whatsapp';
      else if (sid.startsWith('messenger:') || sid.startsWith('manychat:')) ch = 'messenger';

      const hist = Array.isArray(r.history_json) ? r.history_json
        : (Array.isArray(r.history) ? r.history : []);
      const userMsgs = hist.filter(h => h && h.role === 'user').length;
      const modelMsgs = hist.filter(h => h && (h.role === 'model' || h.role === 'bot' || h.role === 'assistant')).length;
      const lastEntry = hist.length ? hist[hist.length - 1] : null;
      const isUnanswered = !!(lastEntry && lastEntry.role === 'user');
      const isPaused = hist.some(h => typeof h?.text === 'string' && h.text.includes('__BOT_PAUSED__'));
      const ts = r.updated_at ? new Date(r.updated_at).getTime() : 0;

      stats.sessionsAll[ch]++;
      stats.sessionsAll.total++;
      stats.messagesAll[ch] += userMsgs;
      stats.messagesAll.total += userMsgs;
      stats.botRepliesAll[ch] += modelMsgs;
      stats.botRepliesAll.total += modelMsgs;
      if (isPaused) { stats.pausedAll[ch]++; stats.pausedAll.total++; }

      if (ts >= weekAgo) {
        stats.sessions7d[ch]++;
        stats.sessions7d.total++;
        stats.messages7d[ch] += userMsgs;
        stats.messages7d.total += userMsgs;
        stats.botReplies7d[ch] += modelMsgs;
        stats.botReplies7d.total += modelMsgs;
      }
      if (ts >= dayAgo) {
        stats.sessions24h[ch]++;
        stats.sessions24h.total++;
        stats.messages24h[ch] += userMsgs;
        stats.messages24h.total += userMsgs;
        stats.botReplies24h[ch] += modelMsgs;
        stats.botReplies24h.total += modelMsgs;
        if (isUnanswered) { stats.unanswered24h[ch]++; stats.unanswered24h.total++; }
      }
    }

    return res.json({ ok: true, rowsScanned: (rows || []).length, ...stats });
  }

  // ?telegram=sync-100-missed — scan last 100 Messenger chats + 100 chat_bot_sessions,
  // auto-register any customer who sent BOTH phone & address (incl. Ghada) with no existing order,
  // and send full details to Telegram (non-PII summary in HTTP response).
  if (req.query?.telegram === 'sync-100-missed') {
    const { createClient } = require('@supabase/supabase-js');
    const { extractPhoneFromText, normalizePhone } = require('../lib/chatSessionStore');
    const { getBundleByKey, resolveBundleFromCustomerText, allocateBundleUnitPrices } = require('../lib/adOffers');
    const { parseVolunteeredDeliveryDetails, looksLikeVolunteeredDeliveryDetails } = require('../lib/chatEngine');
    const sbUrl = process.env.SUPABASE_URL || 'https://ikryeyqrithikabwidov.supabase.co';
    const sbKey = process.env.SERVICE_ROLE || process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;
    const sb = (sbUrl && sbKey) ? createClient(sbUrl, sbKey) : null;
    if (!sb) return res.status(500).json({ ok: false, error: 'Missing service role' });

    const [{ data: recentOrders }, { data: catalogRows }] = await Promise.all([
      sb.from('orders').select('customer_phone').order('created_at', { ascending: false }).limit(600),
      sb.from('products').select('id,slug,name,image_url'),
    ]);
    const catalog = catalogRows || [];
    const orderedPhones = new Set();
    for (const o of (recentOrders || [])) {
      const p = normalizePhone(o.customer_phone);
      if (p) orderedPhones.add(p);
    }

    const fbToken = process.env.MESSENGER_PAGE_TOKEN;
    const candidates = [];
    const seenPhones = new Set();
    let fbScanned = 0;

    const extractGov = (txt) => {
      const t = String(txt || '');
      const map = [
        [/(الجيزة|الجيزه|البراجيل|المهندسين|الدقي|الهرم|فيصل|أكتوبر|اكتوبر|الشيخ\s*زايد)/i, 'الجيزة'],
        [/(القاهرة|القاهره|مصر\s*الجديدة|مدينة\s*نصر|المعادي|التجمع|الرحاب|الشروق|شبرا|حلوان)/i, 'القاهرة'],
        [/(إسكندرية|اسكندرية|الاسكندرية|الإسكندرية|سموحة|ميامي|العصافره|العصافرة)/i, 'الإسكندرية'],
        [/(الشرقية|الشرقيه|الزقازيق|العاشر|الصالحيه|الصالحية)/i, 'الشرقية'],
        [/(الدقهلية|الدقهليه|المنصورة|المنصوره)/i, 'الدقهلية'],
        [/(الغربية|الغربيه|طنطا|المحلة|المحله)/i, 'الغربية'],
        [/(المنوفية|المنوفيه|شبين|قويسنا)/i, 'المنوفية'],
        [/(القليوبية|القليوبيه|بنها|شبرا\s*الخيمة|العبور)/i, 'القليوبية'],
        [/(البحيرة|البحيره|دمنهور|كفر\s*الدوار)/i, 'البحيرة'],
        [/(كفر\s*الشيخ|دسوق)/i, 'كفر الشيخ'],
        [/(أسيوط|اسيوط)/i, 'أسيوط'],
        [/(المنيا|مغاغه|مغاغة)/i, 'المنيا'],
        [/(سوهاج|قنا|الأقصر|الاقصر|أسوان|اسوان|الفيوم|بني\s*سويف|دمياط|بورسعيد|السويس|الإسماعيلية|الغردقة|البحر\s*الأحمر)/i, null],
      ];
      for (const [re, name] of map) {
        const m = t.match(re);
        if (m) return name || m[1];
      }
      return 'القاهرة';
    };

    const addrRe = /(?:شارع|ش\s+|عمارة|عماره|برج|دور|شقة|شقه|بجوار|جمب|جنب|أمام|امام|خلف|متفرع|سنترال|ميدان|قرية|قريه|مركز|مدينة|مدينه|حي|مسجد|طريق|كوبري|محطة|مترو|محافظة|محافظه|كمبوند|البراجيل)/i;

    if (fbToken) {
      try {
        const meRes = await fetch(`https://graph.facebook.com/v19.0/me?fields=id&access_token=${encodeURIComponent(fbToken)}`);
        const pageId = String((meRes.ok ? (await meRes.json())?.id : '') || '');
        let nextUrl = `https://graph.facebook.com/v19.0/me/conversations?limit=50&fields=id,updated_time,participants,messages.limit(20){message,from,created_time}&access_token=${encodeURIComponent(fbToken)}`;
        for (let page = 0; page < 2 && nextUrl; page++) {
          const r = await fetch(nextUrl);
          if (!r.ok) break;
          const d = await r.json();
          const convos = d?.data || [];
          fbScanned += convos.length;
          for (const c of convos) {
            const msgs = c?.messages?.data || [];
            const participant = (c?.participants?.data || []).find(p => String(p.id) !== pageId) || {};
            const customerMsgs = msgs.filter(m => String(m?.from?.id || '') !== pageId && m?.message).map(m => String(m.message).trim());
            if (!customerMsgs.length) continue;
            const combined = [...customerMsgs].reverse().join('\n');
            const phone = extractPhoneFromText(combined);
            if (!phone || phone === '01210021115' || orderedPhones.has(phone) || seenPhones.has(phone)) continue;

            // Find best address message (newest-first)
            let bestName = participant.name || null;
            let bestAddr = null;
            for (const m of customerMsgs) {
              if (looksLikeVolunteeredDeliveryDetails && looksLikeVolunteeredDeliveryDetails(m)) {
                const p = parseVolunteeredDeliveryDetails(m, phone);
                if (p?.name && (!bestName || bestName === participant.name)) bestName = p.name;
                if (p?.address && (!bestAddr || p.address.length > bestAddr.length)) bestAddr = p.address;
              }
              if (!bestAddr && addrRe.test(m) && m.length >= 12) {
                bestAddr = m;
              }
            }
            if (!bestAddr && addrRe.test(combined)) {
              const p = parseVolunteeredDeliveryDetails ? parseVolunteeredDeliveryDetails(combined, phone) : null;
              if (p?.address) bestAddr = p.address;
              if (p?.name && !bestName) bestName = p.name;
            }
            if (!bestAddr || bestAddr.length < 10) continue;

            seenPhones.add(phone);
            const allText = msgs.map(m => String(m?.message || '')).join('\n');
            const bundle = resolveBundleFromCustomerText(combined) || resolveBundleFromCustomerText(allText) || getBundleByKey('post-laser');
            candidates.push({
              sid: `messenger:${participant.id || c.id}`,
              channel: 'messenger',
              name: bestName || 'عميلة فيسبوك',
              phone,
              address: bestAddr.replace(/\n+/g, '، ').slice(0, 280),
              gov: extractGov(bestAddr + ' ' + combined),
              bundle,
            });
          }
          nextUrl = d?.paging?.next || null;
        }
      } catch (e) {
        console.warn('[sync-100-missed] fb scan error:', e.message);
      }
    }

    const { data: sessRows } = await sb
      .from('chat_bot_sessions')
      .select('*')
      .order('updated_at', { ascending: false })
      .limit(100);
    for (const s of (sessRows || [])) {
      const sid = String(s.session_id || '');
      if (/(^|:)(eval[-_]|test[-_])/i.test(sid)) continue;
      const hist = Array.isArray(s.history_json) ? s.history_json : (Array.isArray(s.history) ? s.history : []);
      const userMsgs = hist.filter(h => h?.role === 'user' && h.text).map(h => String(h.text).trim());
      const combined = userMsgs.join('\n');
      const phone = normalizePhone(s.customer_phone) || extractPhoneFromText(combined);
      if (!phone || phone === '01210021115' || orderedPhones.has(phone) || seenPhones.has(phone)) continue;

      let bestAddr = s.checkout_wizard?.details?.address || null;
      let bestName = s.customer_name || s.checkout_wizard?.details?.name || null;
      for (const m of [...userMsgs].reverse()) {
        if (!bestAddr && addrRe.test(m) && m.length >= 12) bestAddr = m;
        if (!bestName && looksLikeVolunteeredDeliveryDetails && looksLikeVolunteeredDeliveryDetails(m)) {
          const p = parseVolunteeredDeliveryDetails(m, phone);
          if (p?.name) bestName = p.name;
          if (p?.address && (!bestAddr || p.address.length > bestAddr.length)) bestAddr = p.address;
        }
      }
      if (!bestAddr || bestAddr.length < 10) continue;

      seenPhones.add(phone);
      const ch = sid.startsWith('instagram:') ? 'instagram'
        : sid.startsWith('whatsapp:') ? 'whatsapp'
        : sid.match(/^(messenger|manychat):/) ? 'messenger' : 'web';
      const bundle = (s.selected_bundle ? getBundleByKey(s.selected_bundle) : null)
        || resolveBundleFromCustomerText(combined)
        || getBundleByKey('post-laser');
      candidates.push({
        sid,
        channel: ch,
        name: bestName || `عميلة ${ch}`,
        phone,
        address: String(bestAddr).replace(/\n+/g, '، ').slice(0, 280),
        gov: s.checkout_wizard?.details?.governorate || extractGov(bestAddr + ' ' + combined),
        bundle,
      });
    }

    const registered = [];
    for (const c of candidates) {
      const b = c.bundle || getBundleByKey('post-laser');
      const orderedProds = b.productSlugs.map(slug => catalog.find(p => p.slug === slug)).filter(Boolean);
      const units = allocateBundleUnitPrices(orderedProds, b.bundlePrice);
      const items = orderedProds.map((prod, i) => ({
        id: Number(prod.id),
        name: prod.name,
        price: Number(units[i]),
        qty: 1,
        bundleSlug: b.slug,
        image: prod.image_url || null,
      }));
      const { data: rpcData, error: rpcErr } = await sb.rpc('create_chat_order_idempotent', {
        p_idempotency_key: `sync100_${c.phone}`,
        p_customer: { name: c.name, phone: c.phone, address: c.address, city: c.gov },
        p_items: items,
        p_payment_method: 'cod',
        p_delivery_method: 'standard',
        p_subtotal: b.bundlePrice,
        p_shipping_cost: 0,
        p_discount: 0,
        p_total: b.bundlePrice,
        p_governorate: c.gov,
        p_deposit_amount: 0,
        p_chat_session_id: c.sid,
        p_chat_channel: c.channel,
      });
      registered.push({
        orderNumber: rpcData?.order?.order_number || rpcData?.order_number || null,
        channel: c.channel,
        gov: c.gov,
        bundle: b.name,
        total: b.bundlePrice,
        name: c.name,
        phone: c.phone,
        address: c.address,
        error: rpcErr?.message || null,
      });
    }

    const tgToken = process.env.TELEGRAM_BOT_TOKEN;
    const tgChatId = process.env.TELEGRAM_CHAT_ID;
    if (tgToken && tgChatId) {
      const msg = registered.length
        ? `✅ فحص آخر ${fbScanned} شات ماسنجر + ${(sessRows || []).length} سيشن — تم تسجيل ${registered.length} أوردر كامل (رقم + عنوان):\n` +
          registered.map((r, i) => `${i + 1}. ${r.orderNumber || 'ERR'} | ${r.name} | ${r.phone} | ${r.gov} | ${r.bundle} (${r.total} ج)\n   📍 ${r.address}`).join('\n')
        : `✅ فحص آخر ${fbScanned} شات ماسنجر + ${(sessRows || []).length} سيشن: مفيش أي أوردر جديد ناقص برقم وعنوان كامل.`;
      await fetch(`https://api.telegram.org/bot${tgToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: tgChatId, text: msg.slice(0, 4000) }),
      }).catch(() => {});
    }

    return res.json({
      ok: true,
      fbScanned,
      sessionsScanned: (sessRows || []).length,
      registeredCount: registered.length,
      registered: registered.map(r => ({
        orderNumber: r.orderNumber,
        channel: r.channel,
        gov: r.gov,
        bundle: r.bundle,
        total: r.total,
        error: r.error,
      })),
    });
  }

  // ?telegram=find-order&q=غاده — non-PII check if an order exists by name/phone/order_number (sends details to Telegram)
  if (req.query?.telegram === 'find-order') {
    const { createClient } = require('@supabase/supabase-js');
    const q = String(req.query?.q || '').trim();
    if (!q) return res.status(400).json({ ok: false, error: 'q required' });
    const sbUrl = process.env.SUPABASE_URL || 'https://ikryeyqrithikabwidov.supabase.co';
    const sbKey = process.env.SERVICE_ROLE || process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;
    const sb = (sbUrl && sbKey) ? createClient(sbUrl, sbKey) : null;
    if (!sb) return res.status(500).json({ ok: false, error: 'Missing service role' });

    const { data: rows, error } = await sb
      .from('orders')
      .select('order_number, status, total, created_at, customer_name, customer_phone')
      .or(`customer_name.ilike.%${q}%,customer_phone.ilike.%${q}%,order_number.ilike.%${q}%`)
      .order('created_at', { ascending: false })
      .limit(5);
    if (error) return res.status(500).json({ ok: false, error: error.message });

    const tgToken = process.env.TELEGRAM_BOT_TOKEN;
    const tgChatId = process.env.TELEGRAM_CHAT_ID;
    if (tgToken && tgChatId && (rows || []).length) {
      const msg = `🔎 نتيجة البحث عن "${q}":\n` + rows.map(r =>
        `• ${r.order_number} | ${r.status} | ${r.total} ج | ${r.customer_name} | ${r.customer_phone}`
      ).join('\n');
      await fetch(`https://api.telegram.org/bot${tgToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: tgChatId, text: msg }),
      }).catch(() => {});
    }

    return res.json({
      ok: true,
      found: (rows || []).length > 0,
      count: (rows || []).length,
      orders: (rows || []).map(r => ({
        order_number: r.order_number,
        status: r.status,
        total: r.total,
        created_at: r.created_at,
      })),
    });
  }

  // ?telegram=monthly-report&month=2026-11 — send monthly orders summary to Telegram
  if (req.query?.telegram === 'monthly-report') {
    const { sendMonthlyReport } = require('../lib/dailyDigest');
    const month = typeof req.query?.month === 'string' ? req.query.month : null;
    const result = await sendMonthlyReport(month);
    return res.json(result);
  }

  // ?telegram=audit-50 — scan last 50 Messenger conversations + last 50 chat_sessions
  // for customer phone numbers/addresses with no matching order in Supabase, and send
  // the full details ONLY to the owner's private Telegram chat (no PII in HTTP response).
  if (req.query?.telegram === 'audit-50') {
    const { createClient } = require('@supabase/supabase-js');
    const { extractPhoneFromText, normalizePhone } = require('../lib/chatSessionStore');
    const { resolveBundleFromCustomerText } = require('../lib/adOffers');
    const sbUrl = process.env.SUPABASE_URL || 'https://ikryeyqrithikabwidov.supabase.co';
    const sbKey = process.env.SERVICE_ROLE || process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;
    const sb = (sbUrl && sbKey) ? createClient(sbUrl, sbKey) : null;
    const fbToken = process.env.MESSENGER_PAGE_TOKEN;
    const tgToken = process.env.TELEGRAM_BOT_TOKEN;
    const tgChatId = process.env.TELEGRAM_CHAT_ID;

    const orderedPhones = new Set();
    if (sb) {
      const { data: recentOrders } = await sb
        .from('orders')
        .select('customer_phone')
        .order('created_at', { ascending: false })
        .limit(400);
      for (const o of (recentOrders || [])) {
        const p = normalizePhone(o.customer_phone);
        if (p) orderedPhones.add(p);
      }
    }

    const missed = [];
    const seenPhones = new Set();
    let fbScanned = 0;
    let fbError = null;

    if (fbToken) {
      try {
        const meRes = await fetch(`https://graph.facebook.com/v19.0/me?fields=id&access_token=${encodeURIComponent(fbToken)}`);
        const meData = meRes.ok ? await meRes.json() : {};
        const pageId = String(meData?.id || '');

        const fbUrl = `https://graph.facebook.com/v19.0/me/conversations?limit=50&fields=id,updated_time,participants,messages.limit(12){message,from,created_time}&access_token=${encodeURIComponent(fbToken)}`;
        const fbRes = await fetch(fbUrl);
        if (!fbRes.ok) {
          fbError = `HTTP ${fbRes.status}: ${await fbRes.text().catch(() => '')}`;
        } else {
          const fbData = await fbRes.json();
          const convos = fbData?.data || [];
          fbScanned = convos.length;
          for (const c of convos) {
            const msgs = c?.messages?.data || [];
            const participant = (c?.participants?.data || []).find(p => String(p.id) !== pageId) || {};
            const customerMsgs = msgs.filter(m => {
              const fid = String(m?.from?.id || '');
              return fid && fid !== pageId && m?.message;
            });
            const combinedText = customerMsgs.map(m => String(m.message).trim()).reverse().join('\n');
            const phone = extractPhoneFromText(combinedText);
            if (!phone || phone === '01210021115') continue;
            if (orderedPhones.has(phone) || seenPhones.has(phone)) continue;
            seenPhones.add(phone);

            const hasAddress = /(?:شارع|ش\s+|عمارة|عماره|برج|دور|شقة|شقه|بجوار|جمب|جنب|أمام|امام|ميدان|قرية|قريه|مركز|مدينة|مدينه|حي|مسجد|طريق|كوبري|محطة|مترو|محافظة|محافظه|كمبوند|القاهرة|الجيزة|الاسكندرية|الإسكندرية|الدقهلية|الشرقية|الغربية|المنوفية|القليوبية|البحيرة|كفر\s*الشيخ|دمياط|بورسعيد|الإسماعيلية|السويس|الفيوم|بني\s*سويف|المنيا|أسيوط|سوهاج|قنا|الأقصر|أسوان|البحر\s*الأحمر|الغردقة|مطروح)/i.test(combinedText);
            const bundle = resolveBundleFromCustomerText(combinedText);
            const lastMsg = msgs[0];
            const lastFromCustomer = lastMsg && String(lastMsg?.from?.id || '') !== pageId;
            const snippet = customerMsgs.map(m => String(m.message).trim()).slice(0, 3).reverse().join(' | ').slice(0, 260);
            missed.push({
              channel: 'messenger',
              name: participant.name || 'عميلة فيسبوك',
              phone,
              hasAddress,
              bundle: bundle?.name || null,
              updatedAt: c.updated_time || null,
              unanswered: !!lastFromCustomer,
              snippet,
            });
          }
        }
      } catch (e) {
        fbError = String(e.message || e);
      }
    }

    let sessionsScanned = 0;
    let sessError = null;
    if (sb) {
      const { data: sessRows, error: qErr } = await sb
        .from('chat_bot_sessions')
        .select('*')
        .order('updated_at', { ascending: false })
        .limit(50);
      if (qErr) sessError = qErr.message;
      sessionsScanned = (sessRows || []).length;
      for (const s of (sessRows || [])) {
        if (/^(manychat|messenger|instagram|web):(eval-|test-)/i.test(String(s.session_id || ''))) continue;
        const sessHist = Array.isArray(s.history_json) ? s.history_json : (Array.isArray(s.history) ? s.history : []);
        const histText = sessHist.filter(h => h.role === 'user').map(h => h.text || '').join('\n');
        const phone = normalizePhone(s.customer_phone) || extractPhoneFromText(histText);
        if (!phone || phone === '01210021115') continue;
        if (orderedPhones.has(phone) || seenPhones.has(phone)) continue;
        seenPhones.add(phone);
        const ch = String(s.session_id || '').startsWith('instagram:') ? 'instagram'
          : String(s.session_id || '').match(/^(messenger|manychat):/) ? 'messenger' : 'web';
        const hasAddress = /(?:شارع|ش\s+|عمارة|عماره|برج|دور|شقة|شقه|محافظة|محافظه|كمبوند|مدينة|مدينه|مركز)/i.test(histText);
        const snippet = sessHist.filter(h => h.role === 'user').slice(-3).map(h => h.text || '').join(' | ').slice(0, 260);
        missed.push({
          channel: ch,
          name: s.customer_name || s.checkout_wizard?.details?.name || 'عميل',
          phone,
          hasAddress,
          bundle: s.selected_bundle || (Array.isArray(s.cart) && s.cart[0]?.name) || null,
          updatedAt: s.updated_at || null,
          unanswered: false,
          snippet,
        });
      }
    }

    let sentToTelegram = false;
    if (tgToken && tgChatId) {
      const header = `🔍 فحص آخر ${fbScanned} شات ماسنجر + ${sessionsScanned} سيشن:\n` +
        (missed.length
          ? `⚠️ تم العثور على ${missed.length} عميل بعت رقم موبايل ومالوش أوردر مسجل:`
          : `✅ مفيش أي عميل بعت رقم موبايل ومالوش أوردر مسجل في آخر 50 شات.`);
      const lines = missed.map((m, idx) =>
        `\n${idx + 1}. [${m.channel}] ${m.name} — ${m.phone}` +
        (m.bundle ? `\n   📦 ${m.bundle}` : '') +
        (m.hasAddress ? ' | 📍 فيها عنوان' : ' | ⚠️ بدون عنوان واضح') +
        (m.unanswered ? ' | ⏳ آخر رسالة بدون رد' : '') +
        `\n   💬 ${m.snippet}`
      );
      let fullMsg = header + lines.join('\n');
      const chunks = [];
      while (fullMsg.length > 3800) {
        let cut = fullMsg.lastIndexOf('\n', 3800);
        if (cut < 1000) cut = 3800;
        chunks.push(fullMsg.slice(0, cut));
        fullMsg = fullMsg.slice(cut);
      }
      if (fullMsg.trim()) chunks.push(fullMsg);
      for (const text of chunks) {
        const tgRes = await fetch(`https://api.telegram.org/bot${tgToken}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chat_id: tgChatId, text }),
        });
        if (tgRes.ok) sentToTelegram = true;
      }
    }

    return res.json({
      ok: true,
      fbScanned,
      fbError,
      sessionsScanned,
      sessError,
      missedCount: missed.length,
      sentToTelegram,
      summary: missed.map(m => ({
        channel: m.channel,
        hasAddress: m.hasAddress,
        bundle: m.bundle,
        unanswered: m.unanswered,
        updatedAt: m.updatedAt,
      })),
    });
  }

  // ?telegram=push-missed-orders — register missed leads (phone present, no order)
  // from last 50 chat_bot_sessions into orders table as pending so staff can call them.
  if (req.query?.telegram === 'push-missed-orders') {
    const { createClient } = require('@supabase/supabase-js');
    const { extractPhoneFromText, normalizePhone } = require('../lib/chatSessionStore');
    const { getBundleByKey, allocateBundleUnitPrices } = require('../lib/adOffers');
    const sbUrl = process.env.SUPABASE_URL || 'https://ikryeyqrithikabwidov.supabase.co';
    const sbKey = process.env.SERVICE_ROLE || process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;
    const sb = (sbUrl && sbKey) ? createClient(sbUrl, sbKey) : null;
    if (!sb) return res.status(500).json({ ok: false, error: 'Missing service role' });

    const { data: catalogRows } = await sb.from('products').select('id,slug,name,image_url');
    const catalog = catalogRows || [];

    const { data: recentOrders } = await sb
      .from('orders')
      .select('customer_phone')
      .order('created_at', { ascending: false })
      .limit(400);
    const orderedPhones = new Set();
    for (const o of (recentOrders || [])) {
      const p = normalizePhone(o.customer_phone);
      if (p) orderedPhones.add(p);
    }

    const { data: sessRows, error: qErr } = await sb
      .from('chat_bot_sessions')
      .select('*')
      .order('updated_at', { ascending: false })
      .limit(50);
    if (qErr) return res.status(500).json({ ok: false, error: qErr.message });

    const created = [];
    const seenPhones = new Set();
    for (const s of (sessRows || [])) {
      if (/^(manychat|messenger|instagram|web):(eval-|test-)/i.test(String(s.session_id || ''))) continue;
      const histText = Array.isArray(s.history)
        ? s.history.filter(h => h.role === 'user').map(h => h.text || '').join('\n')
        : '';
      const phone = normalizePhone(s.customer_phone) || extractPhoneFromText(histText);
      if (!phone || phone === '01210021115') continue;
      if (orderedPhones.has(phone) || seenPhones.has(phone)) continue;
      seenPhones.add(phone);

      const ch = String(s.session_id || '').startsWith('instagram:') ? 'instagram'
        : String(s.session_id || '').match(/^(messenger|manychat):/) ? 'messenger' : 'web';
      const bundleKey = s.selected_bundle || 'post-laser';
      const bundle = getBundleByKey(bundleKey) || getBundleByKey('post-laser');
      const name = s.customer_name || s.checkout_wizard?.details?.name || `عميلة ${ch} (${phone.slice(-4)})`;
      const orderedProds = bundle.productSlugs.map(slug => catalog.find(p => p.slug === slug)).filter(Boolean);
      const units = allocateBundleUnitPrices(orderedProds, bundle.bundlePrice);
      const items = orderedProds.map((prod, i) => ({
        id: Number(prod.id),
        name: prod.name,
        price: Number(units[i]),
        qty: 1,
        bundleSlug: bundle.slug,
        image: prod.image_url || null,
      }));

      const { data: rpcData, error: rpcErr } = await sb.rpc('create_chat_order_idempotent', {
        p_idempotency_key: `audit_lead_${phone}`,
        p_customer: {
          name,
          phone,
          address: 'بانتظار استكمال العنوان تليفونياً — يرجى التواصل مع العميلة',
          city: 'القاهرة',
        },
        p_items: items,
        p_payment_method: 'cod',
        p_delivery_method: 'standard',
        p_subtotal: bundle.bundlePrice,
        p_shipping_cost: 0,
        p_discount: 0,
        p_total: bundle.bundlePrice,
        p_governorate: 'القاهرة',
        p_deposit_amount: 0,
        p_chat_session_id: s.session_id,
        p_chat_channel: ch,
      });
      created.push({
        channel: ch,
        bundle: bundle.name,
        orderNumber: rpcData?.order_number || null,
        error: rpcErr?.message || null,
      });
    }

    const tgToken = process.env.TELEGRAM_BOT_TOKEN;
    const tgChatId = process.env.TELEGRAM_CHAT_ID;
    if (tgToken && tgChatId && created.length) {
      const msg = `✅ تم إضافة ${created.length} عميلات للداش بورد (بانتظار أخذ العنوان تليفونياً):\n` +
        created.map((c, i) => `${i + 1}. ${c.orderNumber || 'ERR'} — [${c.channel}] ${c.bundle}`).join('\n');
      await fetch(`https://api.telegram.org/bot${tgToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: tgChatId, text: msg }),
      }).catch(() => {});
    }

    return res.json({ ok: true, createdCount: created.length, created });
  }

  // ?telegram=diag — why order alerts are not arriving. Returns no secrets:
  // just whether the webhook is registered here, what Telegram last complained
  // about, and whether the configured chat is reachable at all.
  if (req.query?.telegram === 'reply-unanswered') {
    const tok = process.env.MESSENGER_PAGE_TOKEN;
    if (!tok) return res.json({ ok: false, error: 'no_messenger_token' });
    try {
      const { handleInboundMessage } = require('../lib/chatEngine');
      const { sendPageMessage } = require('../lib/metaSend');
      const hours = Math.min(24, Math.max(1, Number(req.query?.hours || 6)));
      const cutoffMs = Date.now() - hours * 60 * 60 * 1000;

      const [meRes, convRes] = await Promise.all([
        fetch(`https://graph.facebook.com/v20.0/me?fields=id,name&access_token=${encodeURIComponent(tok)}`),
        fetch(`https://graph.facebook.com/v20.0/me/conversations?limit=25&fields=id,updated_time,participants,messages.limit(6){id,message,from,created_time}&access_token=${encodeURIComponent(tok)}`),
      ]);
      const me = await meRes.json();
      const convJson = await convRes.json();
      if (!convRes.ok || convJson.error) {
        return res.json({ ok: false, error: convJson.error?.message || `fb_${convRes.status}` });
      }
      const pageId = String(me?.id || '');
      const isPageSender = (from) => {
        const fid = String(from?.id || '');
        const fname = String(from?.name || '').trim();
        return !fid || fid === pageId || fid === '718013791396411' || /^Monta[ñn]a/i.test(fname);
      };
      const threads = Array.isArray(convJson.data) ? convJson.data : [];
      const targets = [];

      for (const th of threads) {
        const upd = th.updated_time ? new Date(th.updated_time).getTime() : 0;
        if (upd < cutoffMs) continue;
        const msgs = Array.isArray(th.messages?.data) ? th.messages.data : [];
        if (!msgs.length) continue;

        const newest = msgs[0];
        const newestText = String(newest?.message || '').trim();
        const newestIsPage = isPageSender(newest?.from);
        const isPageNone = newestIsPage && /^NONE$/i.test(newestText);
        const isCustomerLast = !newestIsPage && newestText.length > 0;
        if (!isCustomerLast && !isPageNone) continue;

        const custMsgObj = isCustomerLast
          ? newest
          : msgs.find((m) => !isPageSender(m?.from) && String(m?.message || '').trim().length > 0);
        if (!custMsgObj) continue;

        const psid = String(custMsgObj?.from?.id || '');
        const custName = custMsgObj?.from?.name || 'عميلة';
        const custText = String(custMsgObj?.message || '').trim();
        if (!psid || !custText) continue;

        targets.push({ psid, custName, custText });
      }

      const details = [];
      let repliedCount = 0;
      for (const t of targets.slice(0, 10)) {
        try {
          const out = await handleInboundMessage({
            trustedCaller: true,
            sid: `messenger:${t.psid}`,
            message: t.custText,
            channel: 'messenger',
          });
          const r1 = String(out?.reply1 || out?.reply || '').trim();
          const r2 = String(out?.reply2 || '').trim();
          let sentOk = false;
          let sendErr = null;
          if (r1 && r1 !== 'NONE') {
            await sendPageMessage(tok, t.psid, r1.replace(/\*\*(.*?)\*\*/g, '$1'));
            sentOk = true;
          }
          if (r2 && r2 !== 'NONE') {
            await sendPageMessage(tok, t.psid, r2.replace(/\*\*(.*?)\*\*/g, '$1'));
          }
          if (sentOk) repliedCount++;
          details.push({ name: t.custName, psid: t.psid, msg: t.custText.slice(0, 40), sentOk, error: sendErr });
        } catch (err) {
          details.push({ name: t.custName, psid: t.psid, msg: t.custText.slice(0, 40), sentOk: false, error: err.message });
        }
      }

      return res.json({
        ok: true,
        scanned: threads.length,
        unansweredFound: targets.length,
        repliedCount,
        details,
      });
    } catch (e) {
      return res.json({ ok: false, error: e.message });
    }
  }

  if (req.query?.telegram === 'bosta-audit') {
    try {
      const { bostaFetch, terminateDelivery } = require('../lib/bosta');
      const apply = req.query?.apply === '1';
      const sbUrl = process.env.SUPABASE_URL || 'https://ikryeyqrithikabwidov.supabase.co';
      const sbKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SERVICE_ROLE;
      if (!sbKey) return res.json({ ok: false, error: 'no_service_role' });

      const [ordRes, bostaRes] = await Promise.all([
        fetch(`${sbUrl}/rest/v1/orders?select=id,order_number,customer_name,status,bosta_delivery_id,bosta_tracking_number,created_at&order=created_at.desc&limit=10`, {
          headers: { apikey: sbKey, Authorization: `Bearer ${sbKey}` },
        }),
        bostaFetch('/deliveries?perPage=50'),
      ]);
      const last10Orders = await ordRes.json();
      const deliveries = bostaRes?.data?.deliveries || bostaRes?.deliveries || [];

      const confirmedDeliveryIds = new Set();
      const confirmedRefs = new Set();
      for (const o of (Array.isArray(last10Orders) ? last10Orders : [])) {
        if (['confirmed', 'preparing', 'shipped', 'delivered'].includes(o.status)) {
          if (o.bosta_delivery_id) confirmedDeliveryIds.add(String(o.bosta_delivery_id));
          if (o.order_number) confirmedRefs.add(String(o.order_number));
        }
      }

      const keep = [];
      const toRemove = [];
      const alreadyDone = [];
      for (const d of deliveries) {
        const id = String(d._id || d.id || '');
        const tracking = String(d.trackingNumber || '');
        const ref = String(d.businessReference || '');
        const stateCode = Number(d.state?.code ?? 0);
        const stateVal = String(d.state?.value || '');
        const receiver = d.receiver?.fullName || d.receiver?.firstName || '';

        const isConfirmedInLast10 = confirmedDeliveryIds.has(id) || (ref && confirmedRefs.has(ref));
        if (stateCode >= 20) {
          alreadyDone.push({ id, tracking, ref, receiver, stateCode, stateVal });
        } else if (isConfirmedInLast10) {
          keep.push({ id, tracking, ref, receiver, stateCode, stateVal });
        } else {
          toRemove.push({ id, tracking, ref, receiver, stateCode, stateVal });
        }
      }

      const removed = [];
      if (apply) {
        for (const item of toRemove) {
          try {
            await terminateDelivery(item.id);
            removed.push({ ...item, ok: true });
            await fetch(`${sbUrl}/rest/v1/orders?bosta_delivery_id=eq.${encodeURIComponent(item.id)}`, {
              method: 'PATCH',
              headers: { apikey: sbKey, Authorization: `Bearer ${sbKey}`, 'Content-Type': 'application/json' },
              body: JSON.stringify({ bosta_delivery_id: null, bosta_tracking_number: null }),
            }).catch(() => {});
          } catch (e) {
            removed.push({ ...item, ok: false, error: e.message });
          }
        }
      }

      return res.json({
        ok: true,
        apply,
        last10Orders: (Array.isArray(last10Orders) ? last10Orders : []).map(o => ({
          order_number: o.order_number,
          name: o.customer_name,
          status: o.status,
          tracking: o.bosta_tracking_number || null,
        })),
        bostaTotal: deliveries.length,
        keepCount: keep.length,
        keep,
        toRemoveCount: toRemove.length,
        toRemove,
        alreadyDoneCount: alreadyDone.length,
        removed: apply ? removed : undefined,
      });
    } catch (e) {
      return res.json({ ok: false, error: e.message });
    }
  }

  if (req.query?.telegram === 'ig-check') {
    const tok = process.env.MESSENGER_PAGE_TOKEN || process.env.INSTAGRAM_PAGE_TOKEN;
    if (!tok) return res.json({ ok: false, error: 'no_page_token' });
    try {
      const [meRes, feedRes] = await Promise.all([
        fetch(`https://graph.facebook.com/v20.0/me?fields=id,name,instagram_business_account{id,username}&access_token=${encodeURIComponent(tok)}`),
        fetch(`https://graph.facebook.com/v20.0/me/feed?limit=10&fields=id,message,full_picture&access_token=${encodeURIComponent(tok)}`),
      ]);
      const me = await meRes.json();
      const feed = await feedRes.json();
      let igMediaStatus = null;
      if (me?.instagram_business_account?.id) {
        const igId = me.instagram_business_account.id;
        const mRes = await fetch(`https://graph.facebook.com/v20.0/${igId}/media?limit=3&fields=id,caption,media_type&access_token=${encodeURIComponent(tok)}`);
        const mJson = await mRes.json();
        igMediaStatus = mJson.error ? { ok: false, error: mJson.error } : { ok: true, count: (mJson.data || []).length };
      }
      const posts = Array.isArray(feed?.data) ? feed.data : [];
      return res.json({
        ok: true,
        pageId: me?.id || null,
        pageName: me?.name || null,
        meError: me?.error || null,
        igAccount: me?.instagram_business_account || null,
        igMediaStatus,
        fbFeedCount: posts.length,
        fbFeedWithImageCount: posts.filter(p => p.full_picture).length,
        fbFeedError: feed?.error || null,
      });
    } catch (e) {
      return res.json({ ok: false, error: e.message });
    }
  }

  if (req.query?.telegram === 'diag') {
    const token = process.env.TELEGRAM_BOT_TOKEN;
    const chatId = process.env.TELEGRAM_CHAT_ID;
    if (!token) return res.json({ configured: false });
    const call = async (method, body) => {
      try {
        const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body || {}),
        });
        return await r.json();
      } catch (e) { return { ok: false, description: String(e.message || e) }; }
    };
    const info = await call('getWebhookInfo');
    const chat = await call('getChat', { chat_id: chatId });
    const me = await call('getMe');
    return res.json({
      configured: true,
      chatIdSet: !!chatId,
      chatIdTail: chatId ? `…${String(chatId).slice(-4)}` : null,
      botUsername: me?.result?.username || null,
      chatReachable: !!chat?.ok,
      chatError: chat?.ok ? null : chat?.description || null,
      chatType: chat?.result?.type || null,
      chatTitle: chat?.result?.title || null,
      webhookRegistered: !!info?.result?.url,
      webhookIsThisSite: !!info?.result?.url && /montana\.com\.eg\/api\/telegram-webhook/.test(info.result.url),
      webhookAllowedUpdates: info?.result?.allowed_updates || null,
      webhookLastError: info?.result?.last_error_message || null,
      webhookPending: info?.result?.pending_update_count ?? null,
      skipWebhookSet: process.env.TELEGRAM_SKIP_WEBHOOK_SET === '1',
    });
  }

  const amazonId = !!(process.env.AMAZON_LWA_CLIENT_ID || process.env.AMAZON_CLIENT_ID);
  const amazonSecret = !!(process.env.AMAZON_LWA_CLIENT_SECRET || process.env.AMAZON_CLIENT_SECRET);
  const amazonRefresh = !!(process.env.AMAZON_LWA_REFRESH_TOKEN || process.env.AMAZON_REFRESH_TOKEN);
  res.json({
    telegram: !!(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID),
    paymob: !!(process.env.PAYMOB_API_KEY && process.env.PAYMOB_INTEGRATION_ID && process.env.PAYMOB_IFRAME_ID),
    bosta: !!process.env.BOSTA_API_KEY,
    whatsapp: !!(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID),
    messenger: !!process.env.MESSENGER_PAGE_TOKEN,
    instagram: !!process.env.INSTAGRAM_PAGE_TOKEN,
    gemini: !!process.env.GEMINI_API_KEY,
    metaPixel: !!getPublicPixelId(),
    metaCapi: !!(getPublicPixelId() && process.env.FB_CAPI_ACCESS_TOKEN),
    serviceRole: !!(process.env.SERVICE_ROLE || process.env.SUPABASE_SERVICE_ROLE_KEY),
    jumia: !!(process.env.JUMIA_CLIENT_ID && process.env.JUMIA_CLIENT_SECRET),
    jumiaRefresh: !!(process.env.JUMIA_REFRESH_TOKEN || process.env.JUMIA_CLIENT_SECRET),
    amazon: amazonId && amazonSecret && amazonRefresh,
  });
};
