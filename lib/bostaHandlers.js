// Bosta create + webhook handlers (invoked from api/send-telegram.js to stay within Vercel fn limit).
const { createClient } = require('@supabase/supabase-js');
const { verifyStoreOrigin, enforceRateLimit } = require('./security');
const { createDelivery, updateDelivery, terminateDelivery, getDelivery, publicWebhookUrl, mapBostaStateToOrderStatus, isBostaReturnedState, verifyWebhookToken, getAwb, createPickup } = require('./bosta');

const SB_URL = process.env.SUPABASE_URL || 'https://ikryeyqrithikabwidov.supabase.co';
const SB_ANON = process.env.SUPABASE_ANON_KEY
  || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlrcnlleXFyaXRoaWthYndpZG92Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE3MzY1ODcsImV4cCI6MjA5NzMxMjU4N30.kNfHPxV4fq67cOF8uFsTrLOxPYcLcmmDO3ScIHzI9Uo';
const SB_SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY
  || process.env.SERVICE_ROLE
  || SB_ANON;

const sb = createClient(SB_URL, SB_SERVICE);
const hasServiceRole = !!(process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SERVICE_ROLE);

function isBostaAutoSendEnabled() {
  if (!process.env.BOSTA_API_KEY) return false;
  // Auto-sending on confirm wastes monthly Bosta quota before the owner verifies/packs.
  // Only send automatically if explicitly opted in via BOSTA_AUTO_SEND=true.
  return process.env.BOSTA_AUTO_SEND === 'true';
}

function resolveWebhookBaseUrl(reqOrUrl) {
  if (typeof reqOrUrl === 'string') return reqOrUrl.replace(/\/$/, '');
  if (reqOrUrl?.headers) {
    const host = reqOrUrl.headers['x-forwarded-host'] || reqOrUrl.headers.host || 'www.montana.com.eg';
    const proto = reqOrUrl.headers['x-forwarded-proto'] || 'https';
    return `${proto}://${host}`;
  }
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/$/, '');
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return 'https://www.montana.com.eg';
}

async function createBostaShipmentForOrder({
  orderId,
  orderNumber,
  webhookBaseUrl,
  forceUpdate = false,
  customerName,
  customerPhone,
  customerAddress,
  subtotal,
  shippingCost,
  total,
  rows,
}) {
  if (!process.env.BOSTA_API_KEY) {
    const err = new Error('BOSTA_API_KEY not configured on server');
    err.status = 503;
    throw err;
  }
  if (!hasServiceRole) {
    const err = new Error('SERVICE_ROLE / SUPABASE_SERVICE_ROLE_KEY required for Bosta sync');
    err.status = 503;
    throw err;
  }

  let query = sb.from('orders').select('*');
  if (orderId) query = query.eq('id', orderId);
  else if (orderNumber) query = query.eq('order_number', orderNumber);
  else {
    const err = new Error('order_id or order_number required');
    err.status = 400;
    throw err;
  }

  const { data: order, error: oErr } = await query.maybeSingle();
  if (oErr) throw oErr;
  if (!order) {
    const err = new Error('Order not found');
    err.status = 404;
    throw err;
  }

  // Sync edited order totals & customer info to Supabase orders table
  const orderPatch = { updated_at: new Date().toISOString() };
  let hasOrderChanges = false;
  if (total != null && !isNaN(Number(total))) { orderPatch.total = Number(total); hasOrderChanges = true; }
  if (subtotal != null && !isNaN(Number(subtotal))) { orderPatch.subtotal = Number(subtotal); hasOrderChanges = true; }
  if (shippingCost != null && !isNaN(Number(shippingCost))) { orderPatch.shipping_cost = Number(shippingCost); hasOrderChanges = true; }
  if (customerName) { orderPatch.customer_name = customerName; hasOrderChanges = true; }
  if (customerPhone) { orderPatch.customer_phone = customerPhone; hasOrderChanges = true; }
  if (customerAddress) { orderPatch.address = customerAddress; hasOrderChanges = true; }

  if (hasOrderChanges) {
    await sb.from('orders').update(orderPatch).eq('id', order.id);
  }

  // Sync edited items to order_items in Supabase
  let items = null;
  if (Array.isArray(rows) && rows.length > 0) {
    try {
      await sb.from('order_items').delete().eq('order_id', order.id);
      const newItems = rows.map(r => ({
        order_id: order.id,
        product_id: r.product_id || null,
        product_name: r.name || 'منتج',
        price: parseFloat(r.pharmacyPrice || r.price) || 0,
        quantity: parseInt(r.qty, 10) || 1,
        total: parseFloat(r.total) || 0,
        product_image: r.image || null,
      }));
      await sb.from('order_items').insert(newItems);
      items = newItems;
    } catch (itErr) {
      console.warn('[bostaHandlers] Error syncing order_items:', itErr.message);
    }
  }

  if (!items) {
    const { data: dbItems, error: iErr } = await sb.from('order_items').select('*').eq('order_id', order.id);
    if (iErr) throw iErr;
    items = dbItems || [];
    try {
      const { data: latestInv } = await sb
        .from('invoices')
        .select('line_items,total,updated_at')
        .eq('order_id', order.id)
        .order('updated_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (latestInv && Array.isArray(latestInv.line_items) && latestInv.line_items.length > 0) {
        const invQty = latestInv.line_items.reduce((s, r) => s + (parseInt(r.qty || r.quantity, 10) || 1), 0);
        const dbQty = items.reduce((s, i) => s + (Number(i.quantity) || 1), 0);
        if (latestInv.line_items.length !== items.length || invQty !== dbQty) {
          const syncedItems = latestInv.line_items.map(r => ({
            order_id: order.id,
            product_id: r.product_id || null,
            product_name: r.name || r.product_name || 'منتج',
            price: parseFloat(r.pharmacyPrice || r.price) || 0,
            quantity: parseInt(r.qty || r.quantity, 10) || 1,
            total: parseFloat(r.total) || 0,
            product_image: r.image || null,
          }));
          await sb.from('order_items').delete().eq('order_id', order.id);
          await sb.from('order_items').insert(syncedItems);
          items = syncedItems;
        }
      }
    } catch (invSyncErr) {
      console.warn('[bostaHandlers] invoice->order_items sync warning:', invSyncErr.message);
    }
  }

  // Fetch updated order from DB to guarantee freshest fields (total, address, phone)
  const { data: freshOrder } = await sb.from('orders').select('*').eq('id', order.id).single();
  const currentOrder = freshOrder || order;

  const webhookUrl = publicWebhookUrl(webhookBaseUrl || resolveWebhookBaseUrl());

  if (currentOrder.bosta_delivery_id) {
    if (forceUpdate) {
      // Try updating the existing Bosta delivery in-place first to avoid burning extra Bosta quota.
      try {
        const expectedCount = Math.max(1, (items || []).reduce((s, i) => s + (Number(i.quantity) || 1), 0));
        const updated = await updateDelivery(currentOrder.bosta_delivery_id, currentOrder, items, { webhookUrl });
        const remoteCount = updated?.raw?.specs?.packageDetails?.itemsCount;
        if (remoteCount != null && Number(remoteCount) !== expectedCount) {
          throw new Error(`Bosta kept stale itemsCount (${remoteCount} != ${expectedCount})`);
        }
        const patch = {
          bosta_delivery_id: updated.deliveryId || currentOrder.bosta_delivery_id,
          bosta_tracking_number: updated.trackingNumber || currentOrder.bosta_tracking_number,
          bosta_status: updated.state || currentOrder.bosta_status,
          updated_at: new Date().toISOString(),
        };
        await sb.from('orders').update(patch).eq('id', currentOrder.id);
        return {
          ok: true,
          updated: true,
          order_id: currentOrder.id,
          order_number: currentOrder.order_number,
          delivery_id: patch.bosta_delivery_id,
          tracking_number: patch.bosta_tracking_number,
          state: patch.bosta_status,
        };
      } catch (updErr) {
        console.warn(`[bostaHandlers] In-place update failed for ${currentOrder.bosta_delivery_id}:`, updErr.message);
        try {
          await terminateDelivery(currentOrder.bosta_delivery_id);
        } catch (termErr) {
          const msg = String(termErr?.message || '');
          const alreadyGone = /404|not\s*found|already|terminated|cancel/i.test(msg);
          if (!alreadyGone) {
            throw new Error(`تعذّر إلغاء البوليصة القديمة على بوسطة (${msg}) — لم يتم إنشاء بوليصة جديدة منعاً للتكرار`);
          }
        }
        const result = await createDelivery(currentOrder, items, { webhookUrl });
        const patch = {
          bosta_delivery_id: result.deliveryId,
          bosta_tracking_number: result.trackingNumber,
          bosta_status: result.state,
          bosta_sent_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
        await sb.from('orders').update(patch).eq('id', currentOrder.id);
        return {
          ok: true,
          updated: true,
          order_id: currentOrder.id,
          order_number: currentOrder.order_number,
          delivery_id: result.deliveryId,
          tracking_number: result.trackingNumber,
          state: result.state,
        };
      }
    }
    return {
      ok: true,
      already: true,
      order_id: currentOrder.id,
      order_number: currentOrder.order_number,
      delivery_id: currentOrder.bosta_delivery_id,
      tracking_number: currentOrder.bosta_tracking_number,
    };
  }
  const orderStatus = String(currentOrder.status || '').toLowerCase();
  if (!['confirmed', 'preparing', 'shipped'].includes(orderStatus)) {
    const err = new Error(`لا يمكن إرسال طلب بحالة (${currentOrder.status || 'pending'}) إلى بوسطة — يجب تأكيد الطلب أولاً من لوحة التحكم`);
    err.status = 400;
    throw err;
  }

  // Atomic claim lock: prevent concurrent double-clicks from creating 2-4 duplicate Bosta shipments
  const { data: claimedRows, error: claimErr } = await sb
    .from('orders')
    .update({ bosta_status: 'creating', updated_at: new Date().toISOString() })
    .eq('id', currentOrder.id)
    .is('bosta_delivery_id', null)
    .or('bosta_status.is.null,bosta_status.neq.creating')
    .select('id');

  if (claimErr || !claimedRows || claimedRows.length === 0) {
    // Another request already claimed or created this shipment; wait briefly & return existing
    await new Promise(r => setTimeout(r, 1200));
    const { data: rechecked } = await sb
      .from('orders')
      .select('id,order_number,bosta_delivery_id,bosta_tracking_number')
      .eq('id', currentOrder.id)
      .maybeSingle();
    if (rechecked?.bosta_delivery_id || rechecked?.bosta_tracking_number) {
      return {
        ok: true,
        already: true,
        order_id: rechecked.id,
        order_number: rechecked.order_number,
        delivery_id: rechecked.bosta_delivery_id,
        tracking_number: rechecked.bosta_tracking_number,
      };
    }
    const err = new Error('جارٍ بالفعل إرسال هذا الطلب لبوسطة — انتظر لحظة وحاول مرة أخرى');
    err.status = 409;
    throw err;
  }

  let result;
  try {
    result = await createDelivery(currentOrder, items, { webhookUrl });
  } catch (createErr) {
    await sb.from('orders').update({ bosta_status: null, updated_at: new Date().toISOString() }).eq('id', currentOrder.id).eq('bosta_status', 'creating');
    throw createErr;
  }

  const patch = {
    bosta_delivery_id: result.deliveryId,
    bosta_tracking_number: result.trackingNumber,
    bosta_status: result.state,
    bosta_sent_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
  if (currentOrder.status === 'confirmed' || currentOrder.status === 'preparing') {
    patch.status = 'shipped';
  }

  const { error: uErr } = await sb.from('orders').update(patch).eq('id', currentOrder.id);
  if (uErr) throw uErr;

  return {
    ok: true,
    order_id: currentOrder.id,
    order_number: currentOrder.order_number,
    delivery_id: result.deliveryId,
    tracking_number: result.trackingNumber,
    state: result.state,
  };
}

/** Fire-and-forget safe wrapper — never throws; logs Bosta rejections (e.g. demo account). */
async function autoSendOrderToBosta({ orderId, orderNumber, webhookBaseUrl }) {
  if (!isBostaAutoSendEnabled()) return { skipped: true, reason: 'disabled' };
  if (!hasServiceRole) return { skipped: true, reason: 'no_service_role' };
  try {
    const result = await createBostaShipmentForOrder({ orderId, orderNumber, webhookBaseUrl });
    if (result.ok && !result.already) {
      console.log('bosta-auto-send: ok', result.order_number, result.tracking_number || result.delivery_id);
    }
    return result;
  } catch (err) {
    console.error('bosta-auto-send:', orderNumber || orderId, err.message, err.data || '');
    return { ok: false, error: err.message };
  }
}

async function handleBostaCreate(req, res) {
  try {
    verifyStoreOrigin(req);
    enforceRateLimit(req, 'bosta-create', { windowMs: 60_000, max: 20 });
  } catch (err) {
    return res.status(err.status || 403).json({ ok: false, error: err.message });
  }

  if (!process.env.BOSTA_API_KEY) {
    return res.status(503).json({ ok: false, error: 'BOSTA_API_KEY not configured on server' });
  }
  if (!hasServiceRole) {
    return res.status(503).json({ ok: false, error: 'SERVICE_ROLE / SUPABASE_SERVICE_ROLE_KEY required for Bosta sync' });
  }

  const orderId = Number(req.body?.order_id) || null;
  const orderNumber = req.body?.order_number || null;
  if (!orderId && !orderNumber) return res.status(400).json({ ok: false, error: 'order_id or order_number required' });

  const forceUpdate = Boolean(req.body?.force_update || req.body?.update);

  try {
    const result = await createBostaShipmentForOrder({
      orderId,
      orderNumber,
      webhookBaseUrl: resolveWebhookBaseUrl(req),
      forceUpdate,
      customerName: req.body?.customer_name,
      customerPhone: req.body?.customer_phone,
      customerAddress: req.body?.customer_address,
      subtotal: req.body?.subtotal,
      shippingCost: req.body?.shipping_cost,
      total: req.body?.total,
      rows: req.body?.rows,
    });
    return res.json({
      ok: true,
      already: !!result.already,
      updated: !!result.updated,
      order_id: result.order_id,
      order_number: result.order_number,
      delivery_id: result.delivery_id,
      tracking_number: result.tracking_number,
      state: result.state,
    });
  } catch (err) {
    console.error('bosta-create:', err.message, err.data || '');
    const status = err.status && err.status >= 400 && err.status < 600 ? err.status : 500;
    return res.status(status).json({ ok: false, error: err.message || 'Bosta request failed' });
  }
}

async function upsertBostaReturnRecord(order, bostaStatus, trackingNumber) {
  if (!hasServiceRole || !order?.order_number) return null;
  const { data: existing } = await sb
    .from('return_requests')
    .select('id, status')
    .eq('order_number', order.order_number)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (existing && (existing.status === 'pending' || existing.status === 'completed')) {
    return existing;
  }
  const details = [
    trackingNumber ? `تتبع بوسطة: ${trackingNumber}` : null,
    bostaStatus ? `حالة بوسطة: ${bostaStatus}` : null,
  ].filter(Boolean).join(' — ') || 'تم إرجاع الشحنة من بوسطة';
  const { data: inserted } = await sb
    .from('return_requests')
    .insert({
      order_number: order.order_number,
      customer_name: order.customer_name || 'عميل',
      customer_phone: order.customer_phone || '',
      reason: 'مرتجع من بوسطة',
      details,
      status: 'pending',
    })
    .select('*')
    .maybeSingle();
  return inserted || null;
}

async function handleBostaWebhook(req, res) {
  try {
    if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });

    const token = req.query?.token
      || req.headers['x-bosta-token']
      || (typeof req.headers.authorization === 'string' && req.headers.authorization.replace(/^Bearer\s+/i, ''));
    if (!verifyWebhookToken(token)) {
      return res.status(401).json({ ok: false, error: 'Invalid webhook token' });
    }

    const body = req.body || {};
    const deliveryId = body._id || body.id || body.deliveryId;
    const trackingNumber = body.trackingNumber || body.tracking_number;
    const businessReference = body.businessReference || body.business_reference;
    const state = body.state?.code ?? body.stateCode ?? body.state;

    if (hasServiceRole && (businessReference || deliveryId)) {
      let query = sb.from('orders').select('id, status, order_number, customer_name, customer_phone, bosta_tracking_number');
      if (businessReference) query = query.eq('order_number', businessReference);
      else query = query.eq('bosta_delivery_id', deliveryId);

      const { data: order } = await query.maybeSingle();
      if (order) {
        const nextStatus = mapBostaStateToOrderStatus(state);
        const isReturned = nextStatus === 'returned' || isBostaReturnedState(body.state || state);
        const patch = { updated_at: new Date().toISOString() };
        if (deliveryId) patch.bosta_delivery_id = deliveryId;
        if (trackingNumber) patch.bosta_tracking_number = trackingNumber;
        patch.bosta_status = String(body.state?.value || body.state || state || '');
        if (isReturned) patch.status = 'returned';
        else if (nextStatus) patch.status = nextStatus;

        await sb.from('orders').update(patch).eq('id', order.id);

        if (isReturned) {
          await upsertBostaReturnRecord(order, patch.bosta_status, trackingNumber || order.bosta_tracking_number);
        } else if (nextStatus === 'delivered') {
          try {
            await sb.rpc('award_order_rewards', { p_order_id: order.id });
          } catch { /* optional */ }
        }
      }
    }

    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error('bosta-webhook:', err.message);
    return res.status(200).json({ ok: true, warning: err.message });
  }
}

async function handleBostaAwb(req, res) {
  try {
    const orderId = req.query?.order_id || req.body?.order_id;
    const orderNumber = req.query?.order_number || req.body?.order_number;
    const deliveryId = req.query?.id || req.query?.delivery_id || req.body?.delivery_id;

    let targetDeliveryId = null;

    // Always fetch fresh live delivery from database if order is specified
    if ((orderId || orderNumber) && hasServiceRole) {
      let q = sb.from('orders').select('*');
      if (orderId) q = q.eq('id', orderId);
      else if (orderNumber) q = q.eq('order_number', orderNumber);
      const { data: order } = await q.maybeSingle();
      if (order?.bosta_delivery_id || order?.bosta_tracking_number) {
        targetDeliveryId = order.bosta_delivery_id || order.bosta_tracking_number;
        try {
          const { data: items } = await sb.from('order_items').select('*').eq('order_id', order.id);
          await updateDelivery(targetDeliveryId, order, items || [], {
            webhookUrl: publicWebhookUrl(resolveWebhookBaseUrl(req)),
          });
        } catch (e) {
          console.warn('bosta-awb in-place sync:', e.message);
        }
      } else if (order) {
        const created = await createBostaShipmentForOrder({
          orderId: order.id,
          webhookBaseUrl: resolveWebhookBaseUrl(req),
        });
        targetDeliveryId = created.delivery_id || created.tracking_number;
      }
    }

    if (!targetDeliveryId) {
      targetDeliveryId = deliveryId;
    }

    if (!targetDeliveryId) {
      return res.status(400).json({ ok: false, error: 'delivery_id or order_id required' });
    }
    const awbData = await getAwb(targetDeliveryId);
    if (!awbData) {
      return res.status(404).json({ ok: false, error: 'AWB not found' });
    }
    if (req.query?.json === 'true' || req.headers?.accept?.includes('application/json')) {
      return res.json({ ok: true, delivery_id: targetDeliveryId, data: awbData });
    }
    const pdfBuffer = Buffer.from(awbData, 'base64');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="awb-${targetDeliveryId}.pdf"`);
    res.setHeader('Content-Length', pdfBuffer.length);
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('Surrogate-Control', 'no-store');
    return res.end(pdfBuffer);
  } catch (err) {
    console.error('bosta-awb:', err.message);
    const status = err.status && err.status >= 400 && err.status < 600 ? err.status : 500;
    return res.status(status).json({ ok: false, error: err.message || 'Failed to fetch AWB' });
  }
}

async function handleBostaPickup(req, res) {
  try {
    if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
    verifyStoreOrigin(req);
    enforceRateLimit(req, 'bosta-pickup', { windowMs: 60_000, max: 10 });
    const { scheduledDate, scheduledTimeSlot, notes } = req.body || {};
    const result = await createPickup({ scheduledDate, scheduledTimeSlot, notes });
    return res.json({
      ok: true,
      pickup: result,
      puid: result?.puid,
      scheduledDate: result?.scheduledDate,
      message: 'تم حجز موعد المندوب بنجاح'
    });
  } catch (err) {
    console.error('bosta-pickup:', err.message, err.data || '');
    return res.status(err.status || 500).json({ ok: false, error: err.message });
  }
}

async function handleBostaCancel(req, res) {
  try {
    if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
    verifyStoreOrigin(req);
    enforceRateLimit(req, 'bosta-cancel', { windowMs: 60_000, max: 30 });
    const { orderId, orderNumber } = req.body || {};
    if (!orderId && !orderNumber) {
      return res.status(400).json({ ok: false, error: 'orderId or orderNumber required' });
    }
    let q = sb.from('orders').select('id, order_number, bosta_delivery_id, bosta_tracking_number');
    if (orderId) q = q.eq('id', orderId);
    else q = q.eq('order_number', orderNumber);
    const { data: order, error } = await q.maybeSingle();
    if (error || !order) return res.json({ ok: true, skipped: true, reason: 'order_not_found' });
    if (!order.bosta_delivery_id) {
      return res.json({ ok: true, skipped: true, reason: 'no_bosta_delivery' });
    }
    try {
      await terminateDelivery(order.bosta_delivery_id);
    } catch (termErr) {
      console.warn('[bosta-cancel] terminateDelivery warning:', termErr.message);
    }
    if (hasServiceRole) {
      await sb.from('orders').update({
        bosta_delivery_id: null,
        bosta_tracking_number: null,
        bosta_status: 'Terminated',
        updated_at: new Date().toISOString(),
      }).eq('id', order.id);
    }
    return res.json({ ok: true, terminated: order.bosta_delivery_id, order_number: order.order_number });
  } catch (err) {
    console.error('bosta-cancel:', err.message);
    return res.status(err.status || 500).json({ ok: false, error: err.message });
  }
}

async function handleBostaSyncReturns(req, res) {
  try {
    if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
    verifyStoreOrigin(req);
    enforceRateLimit(req, 'bosta-sync-returns', { windowMs: 60_000, max: 20 });
    if (!hasServiceRole) return res.status(503).json({ ok: false, error: 'SERVICE_ROLE required' });

    const { data: orders } = await sb
      .from('orders')
      .select('id, order_number, customer_name, customer_phone, status, bosta_delivery_id, bosta_tracking_number, bosta_status')
      .not('bosta_delivery_id', 'is', null)
      .in('status', ['shipped', 'preparing', 'confirmed', 'returned'])
      .order('created_at', { ascending: false })
      .limit(35);

    let checked = 0;
    let syncedCount = 0;
    for (const o of (orders || [])) {
      if (o.status === 'returned') {
        const created = await upsertBostaReturnRecord(o, o.bosta_status || 'Returned', o.bosta_tracking_number);
        if (created) syncedCount++;
        continue;
      }
      if (!process.env.BOSTA_API_KEY || checked >= 25) continue;
      checked++;
      try {
        const delivery = await getDelivery(o.bosta_delivery_id);
        const d = delivery?.data || delivery;
        const st = d?.state;
        const stLabel = String(st?.value || st || '');
        if (isBostaReturnedState(st)) {
          await sb.from('orders').update({
            status: 'returned',
            bosta_status: stLabel,
            updated_at: new Date().toISOString(),
          }).eq('id', o.id);
          await upsertBostaReturnRecord(o, stLabel, o.bosta_tracking_number || d?.trackingNumber);
          syncedCount++;
        } else if (stLabel && stLabel !== o.bosta_status) {
          const nextSt = mapBostaStateToOrderStatus(st);
          const patch = { bosta_status: stLabel, updated_at: new Date().toISOString() };
          if (nextSt) patch.status = nextSt;
          await sb.from('orders').update(patch).eq('id', o.id);
        }
      } catch (e) {
        console.warn('[bosta-sync-returns] getDelivery failed for', o.order_number, e.message);
      }
    }
    return res.json({ ok: true, checked, syncedCount });
  } catch (err) {
    console.error('bosta-sync-returns:', err.message);
    return res.status(err.status || 500).json({ ok: false, error: err.message });
  }
}

async function handleBostaReturnConfirm(req, res) {
  try {
    if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
    verifyStoreOrigin(req);
    enforceRateLimit(req, 'bosta-return-confirm', { windowMs: 60_000, max: 40 });
    if (!hasServiceRole) return res.status(503).json({ ok: false, error: 'SERVICE_ROLE required' });

    const { returnId, orderNumber } = req.body || {};
    if (!returnId && !orderNumber) {
      return res.status(400).json({ ok: false, error: 'returnId or orderNumber required' });
    }

    let rq = sb.from('return_requests').select('*');
    if (returnId) rq = rq.eq('id', returnId);
    else rq = rq.eq('order_number', orderNumber).order('created_at', { ascending: false }).limit(1);
    const { data: retRow, error: rErr } = await rq.maybeSingle();
    if (rErr || !retRow) return res.status(404).json({ ok: false, error: 'طلب الإرجاع غير موجود' });

    if (retRow.status === 'completed') {
      return res.json({ ok: true, alreadyConfirmed: true, restockedItems: [] });
    }

    const { data: order } = await sb
      .from('orders')
      .select('id, order_number, items, status')
      .eq('order_number', retRow.order_number)
      .maybeSingle();

    const restockedItems = [];
    if (order && Array.isArray(order.items)) {
      const { data: products } = await sb.from('products').select('id, name, stock');
      const prodList = products || [];
      for (const item of order.items) {
        const qty = Math.max(1, Number(item.qty || item.quantity || 1));
        const prod = prodList.find(p => Number(p.id) === Number(item.id))
          || prodList.find(p => p.name && item.name && p.name.trim() === String(item.name).trim());
        if (prod) {
          const nextStock = Number(prod.stock || 0) + qty;
          await sb.from('products').update({ stock: nextStock }).eq('id', prod.id);
          prod.stock = nextStock;
          restockedItems.push({ id: prod.id, name: prod.name, addedQty: qty, newStock: nextStock });
        }
      }
      await sb.from('orders').update({
        status: 'returned',
        updated_at: new Date().toISOString(),
      }).eq('id', order.id);
    }

    const nextDetails = (retRow.details ? `${retRow.details} — ` : '') + '✅ تم تأكيد الاستلام وإرجاع الكمية للمخزون';
    await sb.from('return_requests').update({
      status: 'completed',
      details: nextDetails,
    }).eq('id', retRow.id);

    return res.json({ ok: true, restockedItems });
  } catch (err) {
    console.error('bosta-return-confirm:', err.message);
    return res.status(err.status || 500).json({ ok: false, error: err.message });
  }
}

async function handleBostaReship(req, res) {
  try {
    if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
    verifyStoreOrigin(req);
    enforceRateLimit(req, 'bosta-reship', { windowMs: 60_000, max: 30 });
    if (!hasServiceRole) return res.status(503).json({ ok: false, error: 'SERVICE_ROLE required' });
    if (!process.env.BOSTA_API_KEY) return res.status(503).json({ ok: false, error: 'BOSTA_API_KEY not configured' });

    const { returnId, orderNumber } = req.body || {};
    if (!orderNumber) return res.status(400).json({ ok: false, error: 'orderNumber required' });

    const { data: order, error: oErr } = await sb
      .from('orders')
      .select('id, order_number')
      .eq('order_number', orderNumber)
      .maybeSingle();
    if (oErr || !order) return res.status(404).json({ ok: false, error: 'الأوردر غير موجود' });

    await sb.from('orders').update({
      status: 'confirmed',
      updated_at: new Date().toISOString(),
    }).eq('id', order.id);

    const webhookBase = resolveWebhookBaseUrl(req);
    const result = await createBostaShipmentForOrder({ orderId: order.id, webhookBaseUrl: webhookBase, forceUpdate: true });

    await sb.from('orders').update({
      status: 'shipped',
      updated_at: new Date().toISOString(),
    }).eq('id', order.id);

    if (returnId) {
      const { data: retRow } = await sb.from('return_requests').select('details').eq('id', returnId).maybeSingle();
      const nextDetails = (retRow?.details ? `${retRow.details} — ` : '') + `🚚 تم إعادة الإرسال لبوسطة (${result.tracking_number || result.delivery_id || ''})`;
      await sb.from('return_requests').update({
        status: 'approved',
        details: nextDetails,
      }).eq('id', returnId);
    }

    return res.json({
      ok: true,
      order_number: order.order_number,
      delivery_id: result.delivery_id,
      tracking_number: result.tracking_number,
    });
  } catch (err) {
    console.error('bosta-reship:', err.message);
    return res.status(err.status || 500).json({ ok: false, error: err.message });
  }
}

module.exports = {
  handleBostaCreate,
  handleBostaWebhook,
  handleBostaAwb,
  handleBostaPickup,
  handleBostaCancel,
  handleBostaSyncReturns,
  handleBostaReturnConfirm,
  handleBostaReship,
  createBostaShipmentForOrder,
  autoSendOrderToBosta,
  resolveWebhookBaseUrl,
  isBostaAutoSendEnabled,
};

