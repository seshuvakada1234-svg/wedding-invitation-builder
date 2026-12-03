import { VercelRequest, VercelResponse } from "@vercel/node";
import { adminDb } from "../src/lib/firebaseAdmin.js";
import { verifyUser, verifyAdmin } from "../src/lib/authServer.js";
import admin from "firebase-admin";
import Razorpay from "razorpay";
import crypto from "crypto";
import formidable from "formidable";
import { S3Client, PutObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import fs from "fs";
import {
  applyCors,
  buildStorageKey,
  cleanEnv,
  isValidInviteId,
  isValidRazorpayOrderId,
  isValidRazorpayPaymentId,
  isValidRazorpaySignature,
  MAX_UPLOAD_SIZE_BYTES,
  parseStorageKey,
  rateLimit,
  requestIdentity,
  sanitizePublicInvite,
  validateUpload,
} from "../src/lib/security.js";

import { calculateFreeViews, getPublishPrice } from "../src/lib/pricing.js";
import { classifyCheckoutRecovery } from "../src/lib/checkoutRecovery.js";

const TOPUP_VIEWS = 1000;
const TOPUP_RUPEES = 99;
const REDEPLOY_RUPEES = 99;

function serializeFirestoreData(data: Record<string, any>) {
  return Object.fromEntries(
    Object.entries(data).map(([key, value]) => {
      if (value && typeof value === "object" && "toDate" in value && typeof (value as any).toDate === "function") {
        return [key, (value as any).toDate().toISOString()];
      }
      return [key, value];
    })
  );
}

function sanitizeFirestoreData(data: any): any {
  if (data === undefined) return null;
  if (data === null || typeof data !== "object") return data;
  if (Array.isArray(data)) return data.map((item) => sanitizeFirestoreData(item));
  const out: Record<string, any> = {};
  for (const [key, value] of Object.entries(data)) {
    out[key] = value === undefined ? null : sanitizeFirestoreData(value);
  }
  return out;
}

function normalizeInvitationImages(data: any): any {
  if (!data || typeof data !== "object") return data;
  const out = Array.isArray(data) ? [...data] : { ...data };
  for (const [key, value] of Object.entries(out)) {
    if (typeof value === "string") {
      const v = value.trim();
      if (v.startsWith("blob:") || v.startsWith("http://localhost") || v.startsWith("http://127.0.0.1")) {
        (out as any)[key] = "";
      }
    } else if (value && typeof value === "object") {
      (out as any)[key] = normalizeInvitationImages(value);
    }
  }
  return out;
}



let r2Client: S3Client | null = null;
let razorpay: Razorpay | null = null;

function getR2Client() {
  if (r2Client) return r2Client;
  const endpoint = cleanEnv(process.env.R2_ENDPOINT);
  const accessKeyId = cleanEnv(process.env.R2_ACCESS_KEY_ID);
  const secretAccessKey = cleanEnv(process.env.R2_SECRET_ACCESS_KEY);
  if (!endpoint || !accessKeyId || !secretAccessKey) {
    throw new Error("R2_NOT_CONFIGURED");
  }
  r2Client = new S3Client({
    region: "auto",
    endpoint,
    credentials: { accessKeyId, secretAccessKey },
  });
  return r2Client;
}

function getRazorpay() {
  if (razorpay) return razorpay;
  const keyId = cleanEnv(process.env.RAZORPAY_KEY_ID);
  const keySecret = cleanEnv(process.env.RAZORPAY_KEY_SECRET);
  if (!keyId || !keySecret) throw new Error("RAZORPAY_NOT_CONFIGURED");
  razorpay = new Razorpay({ key_id: keyId, key_secret: keySecret });
  return razorpay;
}

function verifyRazorpaySignature(orderId: string, paymentId: string, signature: string): boolean {
  const keySecret = cleanEnv(process.env.RAZORPAY_KEY_SECRET);
  if (!keySecret) return false;
  const hmac = crypto.createHmac("sha256", keySecret);
  hmac.update(`${orderId}|${paymentId}`);
  return hmac.digest("hex") === signature;
}

async function getInviteByIdOrSlug(id: string) {
  let inviteDoc = await adminDb.collection("invites").doc(id).get();
  if (inviteDoc.exists) return inviteDoc;
  const snapshot = await adminDb.collection("invites").where("slug", "==", id).limit(1).get();
  if (!snapshot.empty) {
    inviteDoc = snapshot.docs[0];
  }
  return inviteDoc;
}

async function requireOwnedInvite(uid: string, inviteId: string) {
  const inviteDoc = await adminDb.collection("invites").doc(inviteId).get();
  if (!inviteDoc.exists) {
    return { error: "NOT_FOUND", inviteDoc: null as any };
  }
  if (inviteDoc.data()?.userId !== uid) {
    return { error: "FORBIDDEN", inviteDoc: null as any };
  }
  return { error: null, inviteDoc };
}

async function recoverCheckout(orderId: string, amountPaise: number) {
  const rp = getRazorpay();
  const [order, payments] = await Promise.all([rp.orders.fetch(orderId), rp.orders.fetchPayments(orderId)]);
  const decision = classifyCheckoutRecovery(order, payments.items, amountPaise);
  return { decision, order };
}

async function createOrderRecord(params: {
  orderId: string;
  uid: string;
  type: "deploy" | "topup" | "redeploy";
  amountPaise: number;
  templateId?: string;
  inviteId?: string;
}) {
  await adminDb.collection("paymentOrders").doc(params.orderId).set({
    uid: params.uid,
    type: params.type,
    amountPaise: params.amountPaise,
    currency: "INR",
    templateId: params.templateId || null,
    inviteId: params.inviteId || null,
    status: "created",
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  });
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const method = req.method || "GET";
  const path = (req.url || "").split("?")[0];
  applyCors(req as any, res as any, "GET,POST,PATCH,DELETE,OPTIONS");
  if (method === "OPTIONS") return res.status(200).end();

  try {
    if (path === "/api/health" && method === "GET") {
      return res.json({ status: "ok", timestamp: new Date().toISOString() });
    }

    if (path === "/api/config" && method === "GET") {
      return res.json({ razorpayKeyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || process.env.RAZORPAY_KEY_ID });
    }

    if (path === "/api/register-user" && method === "POST") {
      const uid = await verifyUser(req as any);
      const account = await admin.auth().getUser(uid);
      const ref = adminDb.collection("users").doc(uid);
      await adminDb.runTransaction(async tx => {
        const existing = await tx.get(ref);
        if (!existing.exists) tx.create(ref, {uid, name:account.displayName || "", email:account.email || "", photoURL:account.photoURL || "", createdAt:admin.firestore.FieldValue.serverTimestamp()});
      });
      return res.json({success:true});
    }

    if (path === "/api/check-user" && method === "GET") {
      const uid = await verifyUser(req as any);
      const userDoc = await adminDb.collection("users").doc(uid).get();
      const data = userDoc.data() || {};
      return res.json({
        success: true,
        paid: data.paid === true,
        paidTemplates: data.paidTemplates || {},
        email: data.email || null,
      });
    }

    if (path === "/api/user-status" && method === "GET") {
      const uid = await verifyUser(req as any);
      const userDoc = await adminDb.collection("users").doc(uid).get();
      if (!userDoc.exists) return res.json({ success: true, paid: false, paidTemplates: {} });
      return res.json({ success: true, ...serializeFirestoreData(userDoc.data() || {}) });
    }

    if (path === "/api/get-invites" && method === "GET") {
      const uid = await verifyUser(req as any);
      const snapshot = await adminDb.collection("invites").where("userId", "==", uid).orderBy("updatedAt", "desc").get();
      const invites = snapshot.docs.map((doc) => ({ id: doc.id, ...serializeFirestoreData(doc.data()) }));
      return res.json({ success: true, invites });
    }

    if (path === "/api/get-invite" && method === "GET") {
      const id = req.query.id;
      const inviteId = Array.isArray(id) ? id[0] : id;
      if (!isValidInviteId(inviteId)) return res.status(400).json({ success: false, error: "INVALID_INVITE_ID" });

      const inviteDoc = await getInviteByIdOrSlug(inviteId);
      if (!inviteDoc.exists) return res.status(404).json({ success: false, error: "Invite not found" });

      const raw = inviteDoc.data() || {};
      const shouldIncrement = req.query.increment === "true";

      let uid: string | null = null;
      try {
        uid = await verifyUser(req as any);
      } catch {
        uid = null;
      }

      const isOwner = uid && raw.userId === uid;
      const isPublished = raw.published === true || raw.status === "live";

      if (isOwner) {
        if (shouldIncrement) {
          await inviteDoc.ref.update({ viewsUsed: admin.firestore.FieldValue.increment(1) });
        }
        return res.json({ success: true, invite: { id: inviteDoc.id, ...serializeFirestoreData(raw) } });
      }

      if (!isPublished) {
        return res.status(404).json({ success: false, error: "Invite not found" });
      }

      const viewCount = Number(raw.viewsUsed || raw.views || 0);
      const viewLimit = Number(raw.viewsLimit || raw.viewLimit || raw.freeViews || 500);
      if (shouldIncrement && viewCount < viewLimit) {
        await inviteDoc.ref.update({
          viewsUsed: admin.firestore.FieldValue.increment(1),
          limitExceeded: viewCount + 1 >= viewLimit,
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        });
      }
      const latest = shouldIncrement ? (await inviteDoc.ref.get()).data() || raw : raw;
      return res.json({ success: true, invite: sanitizePublicInvite(inviteDoc.id, serializeFirestoreData(latest)) });
    }

    if (path === "/api/increment-views" && method === "POST") {
      const inviteId = req.body?.inviteId;
      if (!isValidInviteId(inviteId)) return res.status(400).json({ success: false, error: "INVALID_INVITE_ID" });
      const inviteDoc = await adminDb.collection("invites").doc(inviteId).get();
      if (!inviteDoc.exists) return res.status(404).json({ success: false, error: "Invite not found" });
      const data = inviteDoc.data() || {};
      if (data.published !== true && data.status !== "live") {
        return res.status(404).json({ success: false, error: "Invite not found" });
      }
      const viewsUsed = Number(data.viewsUsed || data.views || 0);
      const viewsLimit = Number(data.viewsLimit || data.viewLimit || data.freeViews || 500);
      if (viewsUsed >= viewsLimit) return res.json({ success: true, exceeded: true });
      await inviteDoc.ref.update({
        viewsUsed: admin.firestore.FieldValue.increment(1),
        limitExceeded: viewsUsed + 1 >= viewsLimit,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });
      return res.json({ success: true, exceeded: viewsUsed + 1 >= viewsLimit });
    }

    if (path === "/api/save-draft" && method === "POST") {
      const uid = await verifyUser(req as any);
      const id = req.body?.id;
      if (!isValidInviteId(id)) return res.status(400).json({ success: false, error: "INVALID_INVITE_ID" });
      if (!rateLimit(`save-draft:${uid}`, 60, 60_000)) return res.status(429).json({ success: false, error: "RATE_LIMITED" });

      const existing = await adminDb.collection("invites").doc(id).get();
      if (existing.exists && existing.data()?.userId !== uid) {
        return res.status(403).json({ success: false, error: "FORBIDDEN" });
      }

      const incoming = { ...(req.body || {}) };
      delete incoming.userId;
      delete incoming.email;
      delete incoming.isPaid;
      delete incoming.paymentId;
      delete incoming.paymentStatus;
      delete incoming.viewLimit;
      delete incoming.viewsLimit;
      delete incoming.views;
      delete incoming.viewsUsed;
      delete incoming.deployCount;
      delete incoming.redeployCount;
      delete incoming.status;
      delete incoming.published;
      delete incoming.publishedData;

      const sanitized = sanitizeFirestoreData(normalizeInvitationImages(incoming));
      await adminDb.collection("invites").doc(id).set(
        {
          ...sanitized,
          id,
          slug: id,
          userId: uid,
          hasUnpublishedChanges: true,
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
          createdAt: existing.exists ? existing.data()?.createdAt : admin.firestore.FieldValue.serverTimestamp(),
        },
        { merge: true }
      );
      return res.json({ success: true });
    }

    if (path === "/api/save-invite" && method === "POST") {
      const uid = await verifyUser(req as any);
      const id = req.body?.id;
      if (!isValidInviteId(id)) return res.status(400).json({ success: false, error: "INVALID_INVITE_ID" });

      const existing = await adminDb.collection("invites").doc(id).get();
      if (existing.exists && existing.data()?.userId !== uid) {
        return res.status(403).json({ success: false, error: "FORBIDDEN" });
      }

      const payload = { ...(req.body || {}) };
      const templateId = String(payload.templateId || payload.template || "minimal").trim().toLowerCase();
      const userDoc = await adminDb.collection("users").doc(uid).get();
      const userData = userDoc.data() || {};
      const isTemplatePaid = userData.paid === true || userData.paidTemplates?.[templateId] === true;
      if (!isTemplatePaid) {
        return res.status(402).json({ success: false, error: "paymentRequired" });
      }

      delete payload.userId;
      delete payload.email;
      delete payload.isPaid;
      delete payload.paymentId;
      delete payload.paymentStatus;
      delete payload.viewLimit;
      delete payload.viewsLimit;
      delete payload.views;
      delete payload.viewsUsed;
      delete payload.deployCount;
      delete payload.redeployCount;
      delete payload.admin;

      const sanitized = sanitizeFirestoreData(normalizeInvitationImages(payload));
      const existingData = existing.data() || {};
      const bookedPrice = userData.paidTemplatePrices?.[templateId];
      const templatePricing = (await adminDb.collection("templates").doc(templateId).get()).data()?.publishPrice;
      const includedViews = calculateFreeViews(getPublishPrice(templateId, bookedPrice ?? templatePricing));
      await adminDb.collection("invites").doc(id).set(
        {
          ...sanitized,
          id,
          slug: id,
          template: templateId,
          userId: uid,
          status: "live",
          published: true,
          hasUnpublishedChanges: false,
          publishedAt: existingData.publishedAt || admin.firestore.FieldValue.serverTimestamp(),
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
          freeViews: existingData.freeViews || includedViews,
          viewsLimit: existingData.viewsLimit || existingData.viewLimit || existingData.freeViews || includedViews,
          viewsUsed: existingData.viewsUsed || existingData.views || 0,
        },
        { merge: true }
      );
      return res.json({ success: true });
    }

    if (path === "/api/create-order" && method === "POST") {
      const uid = await verifyUser(req as any);
      if (!rateLimit(`create-order:${uid}`, 10, 60_000)) return res.status(429).json({ success: false, error: "RATE_LIMITED" });

      const templateIdRaw = req.body?.templateId;
      const templateId = typeof templateIdRaw === "string" ? templateIdRaw.trim().toLowerCase() : "";
      if (!templateId || !/^[a-z0-9_-]{3,64}$/.test(templateId)) {
        return res.status(400).json({ success: false, error: "INVALID_TEMPLATE_ID" });
      }

      const templateDoc = await adminDb.collection("templates").doc(templateId).get();
      const templatePricing = templateDoc.data();
      if (templatePricing?.enabled === false) return res.status(403).json({ success: false, error: "TEMPLATE_DISABLED" });

      const amountPaise = Math.round(getPublishPrice(templateId, templatePricing?.publishPrice) * 100);
      if (req.body?.expectedAmount !== undefined && req.body.expectedAmount !== amountPaise) {
        return res.status(409).json({ success: false, error: "PRICE_CHANGED", amount: amountPaise });
      }
      const rp = getRazorpay();
      const order = await rp.orders.create({ amount: amountPaise, currency: "INR", receipt: `deploy_${Date.now()}_${uid.slice(0,12)}` });
      await createOrderRecord({ orderId: order.id, uid, type: "deploy", amountPaise, templateId });
      return res.json({ success: true, order, amount: amountPaise, templateId });
    }

    if (path === "/api/create-topup-order" && method === "POST") {
      const uid = await verifyUser(req as any);
      const inviteId = req.body?.inviteId;
      if (!isValidInviteId(inviteId)) return res.status(400).json({ success: false, error: "INVALID_INVITE_ID" });
      const owner = await requireOwnedInvite(uid, inviteId);
      if (owner.error === "NOT_FOUND") return res.status(404).json({ success: false, error: "Invite not found" });
      if (owner.error) return res.status(403).json({ success: false, error: "FORBIDDEN" });

      if (!rateLimit(`create-topup-order:${uid}`, 10, 60_000)) return res.status(429).json({ success: false, error: "RATE_LIMITED" });

      const amountPaise = TOPUP_RUPEES * 100;
      const rp = getRazorpay();
      const order = await rp.orders.create({ amount: amountPaise, currency: "INR", receipt: `topup_${crypto.randomBytes(12).toString("hex")}` });
      await createOrderRecord({ orderId: order.id, uid, type: "topup", amountPaise, inviteId });
      return res.json({ success: true, order, amount: amountPaise });
    }

    if (path === "/api/create-redeploy-order" && method === "POST") {
      const uid = await verifyUser(req as any);
      const inviteId = req.body?.inviteId;
      if (!isValidInviteId(inviteId)) return res.status(400).json({ success: false, error: "INVALID_INVITE_ID" });
      const owner = await requireOwnedInvite(uid, inviteId);
      if (owner.error === "NOT_FOUND") return res.status(404).json({ success: false, error: "Invite not found" });
      if (owner.error) return res.status(403).json({ success: false, error: "FORBIDDEN" });

      if (!rateLimit(`create-redeploy-order:${uid}`, 10, 60_000)) return res.status(429).json({ success: false, error: "RATE_LIMITED" });

      const amountPaise = REDEPLOY_RUPEES * 100;
      const rp = getRazorpay();
      const order = await rp.orders.create({ amount: amountPaise, currency: "INR", receipt: `redeploy_${crypto.randomBytes(12).toString("hex")}` });
      await createOrderRecord({ orderId: order.id, uid, type: "redeploy", amountPaise, inviteId });
      return res.json({ success: true, order, amount: amountPaise });
    }

    if (path === "/api/verify-payment" && method === "POST") {
      const uid = await verifyUser(req as any);
      if (!rateLimit(`verify-payment:${uid}`, 20, 60_000)) return res.status(429).json({ success: false, error: "RATE_LIMITED" });

      let { razorpay_order_id, razorpay_payment_id, razorpay_signature, templateId } = req.body || {};
      const recovery = req.body?.recover === true;
      if (recovery) {
        if (!isValidRazorpayOrderId(razorpay_order_id)) return res.status(400).json({success:false,error:"INVALID_ORDER"});
        const record = (await adminDb.collection("paymentOrders").doc(razorpay_order_id).get()).data();
        if (!record || record.uid !== uid || record.type !== "deploy" || record.templateId !== templateId) return res.status(403).json({success:false,error:"FORBIDDEN"});
        if (record.status === "paid") return res.json({ success: true, replay: true });
        const { decision, order } = await recoverCheckout(razorpay_order_id, Number(record.amountPaise));
        if (decision.state === "pending") return res.json({ success: false, pending: true });
        if (decision.state === "reopen") return res.json({ success: false, reopen: true, order });
        razorpay_payment_id = decision.paymentId;
      }
      if (!isValidRazorpayOrderId(razorpay_order_id) || !isValidRazorpayPaymentId(razorpay_payment_id) || (!recovery && !isValidRazorpaySignature(razorpay_signature))) {
        return res.status(400).json({ success: false, error: "INVALID_PAYMENT_PAYLOAD" });
      }
      if (!recovery && !verifyRazorpaySignature(razorpay_order_id, razorpay_payment_id, razorpay_signature)) {
        return res.status(400).json({ success: false, error: "Invalid signature" });
      }

      const orderRef = adminDb.collection("paymentOrders").doc(razorpay_order_id);
      const orderDoc = await orderRef.get();
      if (!orderDoc.exists) return res.status(400).json({ success: false, error: "UNKNOWN_ORDER" });
      const orderData = orderDoc.data() || {};
      if (orderData.uid !== uid || orderData.type !== "deploy") return res.status(403).json({ success: false, error: "FORBIDDEN" });
      if (orderData.status === "paid") return res.json({ success: true, replay: true });

      const rp = getRazorpay();
      const payment = await rp.payments.fetch(razorpay_payment_id);
      if (payment.order_id !== razorpay_order_id) return res.status(400).json({ success: false, error: "ORDER_PAYMENT_MISMATCH" });
      if (Number(payment.amount) !== Number(orderData.amountPaise)) return res.status(400).json({ success: false, error: "INVALID_AMOUNT" });
      if ((payment.currency || "").toUpperCase() !== "INR") return res.status(400).json({ success: false, error: "INVALID_CURRENCY" });
      if (payment.status !== "captured") return res.status(400).json({ success: false, error: "PAYMENT_NOT_CAPTURED" });

      await adminDb.runTransaction(async (txn) => {
        const freshOrder = await txn.get(orderRef);
        if (freshOrder.data()?.status === "paid") return;
        txn.set(orderRef, {
          status: "paid",
          paymentId: razorpay_payment_id,
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        }, { merge: true });

        const normalizedTemplate = String(orderData.templateId || templateId || "minimal").toLowerCase();
        txn.set(adminDb.collection("users").doc(uid), {
          paidTemplates: { [normalizedTemplate]: true },
          paidTemplatePrices: { [normalizedTemplate]: Number(orderData.amountPaise) / 100 },
          ...(normalizedTemplate === "minimal" || normalizedTemplate === "all_access" ? { paid: true } : {}),
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        }, { merge: true });

        txn.set(adminDb.collection("payments").doc(razorpay_payment_id), {
          userId: uid,
          templateId: normalizedTemplate,
          amount: Number(orderData.amountPaise) / 100,
          amountPaise: Number(orderData.amountPaise),
          currency: "INR",
          paymentType: "deploy",
          razorpayPaymentId: razorpay_payment_id,
          razorpayOrderId: razorpay_order_id,
          status: "paid",
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
        }, { merge: true });
      });

      return res.json({ success: true });
    }

    if (path === "/api/verify-topup-payment" && method === "POST") {
      const uid = await verifyUser(req as any);
      const { razorpay_order_id, razorpay_payment_id, razorpay_signature, inviteId } = req.body || {};
      if (!isValidInviteId(inviteId) || !isValidRazorpayOrderId(razorpay_order_id) || !isValidRazorpayPaymentId(razorpay_payment_id) || !isValidRazorpaySignature(razorpay_signature)) {
        return res.status(400).json({ success: false, error: "INVALID_PAYMENT_PAYLOAD" });
      }
      if (!verifyRazorpaySignature(razorpay_order_id, razorpay_payment_id, razorpay_signature)) {
        return res.status(400).json({ success: false, error: "Invalid signature" });
      }

      const owner = await requireOwnedInvite(uid, inviteId);
      if (owner.error === "NOT_FOUND") return res.status(404).json({ success: false, error: "Invite not found" });
      if (owner.error) return res.status(403).json({ success: false, error: "FORBIDDEN" });

      const orderRef = adminDb.collection("paymentOrders").doc(razorpay_order_id);
      const orderDoc = await orderRef.get();
      const orderData = orderDoc.data() || {};
      if (!orderDoc.exists || orderData.uid !== uid || orderData.type !== "topup" || orderData.inviteId !== inviteId) {
        return res.status(403).json({ success: false, error: "FORBIDDEN" });
      }
      if (orderData.status === "paid") return res.json({ success: true, replay: true });

      const rp = getRazorpay();
      const payment = await rp.payments.fetch(razorpay_payment_id);
      if (payment.order_id !== razorpay_order_id) return res.status(400).json({ success: false, error: "ORDER_PAYMENT_MISMATCH" });
      if (Number(payment.amount) !== TOPUP_RUPEES * 100) return res.status(400).json({ success: false, error: "INVALID_AMOUNT" });
      if ((payment.currency || "").toUpperCase() !== "INR") return res.status(400).json({ success: false, error: "INVALID_CURRENCY" });

      await adminDb.runTransaction(async (txn) => {
        const freshOrder = await txn.get(orderRef);
        if (freshOrder.data()?.status === "paid") return;
        const inviteRef = adminDb.collection("invites").doc(inviteId);
        const inviteSnap = await txn.get(inviteRef);
        const inviteData = inviteSnap.data() || {};
        const currentLimit = Number(inviteData.viewsLimit || inviteData.viewLimit || inviteData.freeViews || 500);
        txn.update(inviteRef, {
          viewsLimit: currentLimit + TOPUP_VIEWS,
          limitExceeded: false,
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        });
        txn.set(orderRef, { status: "paid", paymentId: razorpay_payment_id, updatedAt: admin.firestore.FieldValue.serverTimestamp() }, { merge: true });
        txn.set(adminDb.collection("payments").doc(razorpay_payment_id), {
          userId: uid,
          invitationId: inviteId,
          paymentType: "topup",
          amount: TOPUP_RUPEES,
          amountPaise: TOPUP_RUPEES * 100,
          currency: "INR",
          viewsAdded: TOPUP_VIEWS,
          razorpayPaymentId: razorpay_payment_id,
          razorpayOrderId: razorpay_order_id,
          status: "paid",
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
        }, { merge: true });
      });

      return res.json({ success: true });
    }

    if (path === "/api/verify-redeploy-payment" && method === "POST") {
      const uid = await verifyUser(req as any);
      if (!rateLimit(`verify-redeploy-payment:${uid}`, 20, 60_000)) return res.status(429).json({ success: false, error: "RATE_LIMITED" });
      let { razorpay_order_id, razorpay_payment_id, razorpay_signature, inviteId } = req.body || {};
      const recovery = req.body?.recover === true;
      if (!isValidInviteId(inviteId) || !isValidRazorpayOrderId(razorpay_order_id) || (!recovery && (!isValidRazorpayPaymentId(razorpay_payment_id) || !isValidRazorpaySignature(razorpay_signature)))) {
        return res.status(400).json({ success: false, error: "INVALID_PAYMENT_PAYLOAD" });
      }
      if (!recovery && !verifyRazorpaySignature(razorpay_order_id, razorpay_payment_id, razorpay_signature)) {
        return res.status(400).json({ success: false, error: "Invalid signature" });
      }

      const owner = await requireOwnedInvite(uid, inviteId);
      if (owner.error === "NOT_FOUND") return res.status(404).json({ success: false, error: "Invite not found" });
      if (owner.error) return res.status(403).json({ success: false, error: "FORBIDDEN" });

      const orderRef = adminDb.collection("paymentOrders").doc(razorpay_order_id);
      const orderDoc = await orderRef.get();
      const orderData = orderDoc.data() || {};
      if (!orderDoc.exists || orderData.uid !== uid || orderData.type !== "redeploy" || orderData.inviteId !== inviteId) {
        return res.status(403).json({ success: false, error: "FORBIDDEN" });
      }
      if (orderData.status === "paid") return res.json({ success: true, replay: true });

      if (recovery) {
        const { decision, order } = await recoverCheckout(razorpay_order_id, Number(orderData.amountPaise));
        if (decision.state === "pending") return res.json({ success: false, pending: true });
        if (decision.state === "reopen") return res.json({ success: false, reopen: true, order });
        razorpay_payment_id = decision.paymentId;
      }

      const rp = getRazorpay();
      const payment = await rp.payments.fetch(razorpay_payment_id);
      if (payment.order_id !== razorpay_order_id) return res.status(400).json({ success: false, error: "ORDER_PAYMENT_MISMATCH" });
      if (Number(payment.amount) !== REDEPLOY_RUPEES * 100) return res.status(400).json({ success: false, error: "INVALID_AMOUNT" });
      if ((payment.currency || "").toUpperCase() !== "INR") return res.status(400).json({ success: false, error: "INVALID_CURRENCY" });

      if (payment.status !== "captured") return res.status(400).json({ success: false, error: "PAYMENT_NOT_CAPTURED" });

      await adminDb.runTransaction(async (txn) => {
        const freshOrder = await txn.get(orderRef);
        if (freshOrder.data()?.status === "paid") return;
        const inviteRef = adminDb.collection("invites").doc(inviteId);
        const inviteSnap = await txn.get(inviteRef);
        const inviteData = inviteSnap.data() || {};
        txn.update(inviteRef, {
          hasUnpublishedChanges: false,
          publishedData: inviteData.draftData || inviteData.publishedData || {},
          redeployCount: admin.firestore.FieldValue.increment(1),
          lastPublishedAt: admin.firestore.FieldValue.serverTimestamp(),
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        });
        txn.set(orderRef, { status: "paid", paymentId: razorpay_payment_id, updatedAt: admin.firestore.FieldValue.serverTimestamp() }, { merge: true });
        txn.set(adminDb.collection("payments").doc(razorpay_payment_id), {
          userId: uid,
          invitationId: inviteId,
          paymentType: "redeploy",
          amount: REDEPLOY_RUPEES,
          amountPaise: REDEPLOY_RUPEES * 100,
          currency: "INR",
          razorpayPaymentId: razorpay_payment_id,
          razorpayOrderId: razorpay_order_id,
          status: "paid",
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
        }, { merge: true });
      });

      return res.json({ success: true });
    }

    if (path === "/api/upload" && method === "POST") {
      const uid = await verifyUser(req as any);
      if (!rateLimit(`upload:${uid}`, 30, 60_000)) return res.status(429).json({ success: false, error: "RATE_LIMITED" });

      const form = formidable({ maxFileSize: MAX_UPLOAD_SIZE_BYTES, maxTotalFileSize: MAX_UPLOAD_SIZE_BYTES, allowEmptyFiles: false });
      const [fields, files] = await form.parse(req as any);
      const uploadedFile = files.file || files.image || files.photo || files.coverImage || files.gallery;
      const file = Array.isArray(uploadedFile) ? uploadedFile[0] : uploadedFile;
      if (!file) return res.status(400).json({ success: false, error: "No file uploaded" });

      const inviteIdRaw = Array.isArray(fields.inviteId) ? fields.inviteId[0] : fields.inviteId;
      if (!isValidInviteId(inviteIdRaw)) return res.status(400).json({ success: false, error: "INVALID_INVITE_ID" });
      const owner = await requireOwnedInvite(uid, inviteIdRaw);
      if (owner.error === "NOT_FOUND") return res.status(404).json({ success: false, error: "Invite not found" });
      if (owner.error) return res.status(403).json({ success: false, error: "FORBIDDEN" });

      const mediaType = Array.isArray(fields.mediaType) ? fields.mediaType[0] : fields.mediaType;
      const uploadValidation = mediaType === "audio" ? validateUpload(file,new Set(["audio/mpeg","audio/mp4"]),4*1024*1024) : validateUpload(file);
      if (!uploadValidation.valid) return res.status(400).json({ success: false, error: uploadValidation.error });

      const key = buildStorageKey(uid, inviteIdRaw, file.mimetype || "", file.originalFilename || "upload");
      const bucket = cleanEnv(process.env.R2_BUCKET);
      const endpoint = cleanEnv(process.env.R2_ENDPOINT);
      const publicBase = cleanEnv(process.env.R2_PUBLIC_URL).replace(/\/$/, "");
      if (!bucket || !endpoint) return res.status(500).json({ success: false, error: "R2_NOT_CONFIGURED" });

      const client = getR2Client();
      await client.send(new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: fs.readFileSync(file.filepath),
        ContentType: file.mimetype || "application/octet-stream",
      }));

      const url = publicBase ? `${publicBase}/${key}` : `${endpoint}/${bucket}/${key}`;
      return res.json({ success: true, url, key });
    }

    if (path === "/api/delete" && method === "DELETE") {
      const uid = await verifyUser(req as any);
      const key = req.body?.key;
      const parsed = parseStorageKey(key);
      if (!parsed) return res.status(400).json({ success: false, error: "INVALID_STORAGE_KEY" });
      if (parsed.uid !== uid) return res.status(403).json({ success: false, error: "FORBIDDEN" });

      const owner = await requireOwnedInvite(uid, parsed.inviteId);
      if (owner.error === "NOT_FOUND") return res.status(404).json({ success: false, error: "Invite not found" });
      if (owner.error) return res.status(403).json({ success: false, error: "FORBIDDEN" });

      const bucket = cleanEnv(process.env.R2_BUCKET);
      if (!bucket) return res.status(500).json({ success: false, error: "R2_NOT_CONFIGURED" });
      await getR2Client().send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
      return res.status(200).json({ success: true });
    }

    if (path === "/api/admin/all-invites" && method === "GET") {
      await verifyAdmin(req as any);
      const snapshot = await adminDb.collection("invites").orderBy("updatedAt", "desc").limit(100).get();
      return res.json({ success: true, invites: snapshot.docs.map((doc) => ({ id: doc.id, ...serializeFirestoreData(doc.data()) })) });
    }

    if (path.startsWith("/api/admin/invite/") && method === "DELETE") {
      await verifyAdmin(req as any);
      const id = path.split("/").pop();
      if (!isValidInviteId(id)) return res.status(400).json({ success: false, error: "INVALID_INVITE_ID" });
      await adminDb.collection("invites").doc(id).delete();
      return res.json({ success: true });
    }

    if (path.includes("/api/admin/invite/") && path.endsWith("/unpublish") && method === "PATCH") {
      await verifyAdmin(req as any);
      const id = path.replace("/api/admin/invite/", "").replace("/unpublish", "");
      if (!isValidInviteId(id)) return res.status(400).json({ success: false, error: "INVALID_INVITE_ID" });
      await adminDb.collection("invites").doc(id).update({
        published: false,
        status: "draft",
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });
      return res.json({ success: true });
    }

    return res.status(404).json({ success: false, error: "Route not found" });
  } catch (error: any) {
    if (error?.message === "UNAUTHENTICATED") {
      return res.status(401).json({ success: false, error: "UNAUTHENTICATED" });
    }
    if (error?.message === "UNAUTHORIZED") {
      return res.status(403).json({ success: false, error: "UNAUTHORIZED" });
    }
    const key = requestIdentity(req as any);
    console.error("API error", { path, method, key, message: error?.message || "unknown" });
    return res.status(500).json({ success: false, error: "Internal Server Error" });
  }
}
