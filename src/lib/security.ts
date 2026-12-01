import crypto from "crypto";

type AnyReq = {
  headers?: Record<string, string | string[] | undefined>;
  socket?: { remoteAddress?: string };
  ip?: string;
};

type AnyRes = {
  setHeader: (name: string, value: string) => void;
  status: (code: number) => { end: () => void };
};

const DEFAULT_ALLOWED_IMAGE_MIME = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
]);

const rateStore = new Map<string, { count: number; resetAt: number }>();

export const MAX_UPLOAD_SIZE_BYTES = 50 * 1024 * 1024;

export function cleanEnv(value: string | undefined): string {
  return (value || "").trim().replace(/^['\"]|['\"]$/g, "");
}

export function getRequestOrigin(req: AnyReq): string {
  const raw = req.headers?.origin;
  if (typeof raw === "string") return raw;
  if (Array.isArray(raw)) return raw[0] || "";
  return "";
}

export function getAllowedOrigins(): string[] {
  const configured = cleanEnv(process.env.CORS_ALLOWED_ORIGINS || "");
  const origins = configured
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);

  if (process.env.NODE_ENV !== "production") {
    origins.push("http://localhost:5173", "http://localhost:3000");
  }

  return Array.from(new Set(origins));
}

export function applyCors(req: AnyReq, res: AnyRes, methods: string): boolean {
  const origin = getRequestOrigin(req);
  const allowed = getAllowedOrigins();

  if (origin && allowed.includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }

  res.setHeader("Access-Control-Allow-Methods", methods);
  res.setHeader("Access-Control-Allow-Headers", "Authorization,Content-Type");
  return true;
}

export function isValidInviteId(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{3,128}$/.test(value);
}

export function isValidRazorpayOrderId(value: unknown): value is string {
  return typeof value === "string" && /^order_[A-Za-z0-9]+$/.test(value);
}

export function isValidRazorpayPaymentId(value: unknown): value is string {
  return typeof value === "string" && /^pay_[A-Za-z0-9]+$/.test(value);
}

export function isValidRazorpaySignature(value: unknown): value is string {
  return typeof value === "string" && /^[a-f0-9]{64}$/i.test(value);
}

export function safeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_").replace(/\.\.+/g, ".").slice(0, 120);
}

export function getFileExtensionFromMime(mime: string): string {
  const normalized = (mime || "").toLowerCase();
  if (normalized === "image/jpeg") return "jpg";
  if (normalized === "image/png") return "png";
  if (normalized === "image/webp") return "webp";
  if (normalized === "image/gif") return "gif";
  if (normalized === "image/avif") return "avif";
  if (normalized === "audio/mpeg") return "mp3";
  if (normalized === "audio/mp4") return "m4a";
  return "bin";
}

export function validateUpload(
  input: { mimetype?: string | null; size?: number; originalFilename?: string | null },
  allowedMimes: Set<string> = DEFAULT_ALLOWED_IMAGE_MIME,
  maxUploadSize = MAX_UPLOAD_SIZE_BYTES
): { valid: boolean; error?: string } {
  const mime = (input.mimetype || "").toLowerCase();
  if (!allowedMimes.has(mime)) {
    return { valid: false, error: "Unsupported file type" };
  }

  const size = Number(input.size || 0);
  if (!Number.isFinite(size) || size <= 0 || size > maxUploadSize) {
    return { valid: false, error: `File must be between 1 byte and ${maxUploadSize} bytes` };
  }

  const name = input.originalFilename || "";
  if (name.includes("..") || name.includes("/") || name.includes("\\")) {
    return { valid: false, error: "Invalid filename" };
  }

  return { valid: true };
}

export function buildStorageKey(uid: string, inviteId: string, mimeType: string, originalFilename?: string): string {
  const safeBase = safeFileName(originalFilename || "upload").replace(/\.[a-zA-Z0-9]+$/, "");
  const ext = getFileExtensionFromMime(mimeType);
  const nonce = crypto.randomBytes(8).toString("hex");
  return `users/${uid}/${inviteId}/${Date.now()}-${nonce}-${safeBase}.${ext}`;
}

export function parseStorageKey(key: unknown): { uid: string; inviteId: string } | null {
  if (typeof key !== "string") return null;
  if (key.includes("..") || key.includes("\\")) return null;
  const match = key.match(/^users\/([A-Za-z0-9_-]{3,128})\/([A-Za-z0-9_-]{3,128})\/[A-Za-z0-9._-]+$/);
  if (!match) return null;
  return { uid: match[1], inviteId: match[2] };
}

export function rateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const current = rateStore.get(key);

  if (!current || now > current.resetAt) {
    rateStore.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }

  if (current.count >= maxRequests) {
    return false;
  }

  current.count += 1;
  rateStore.set(key, current);
  return true;
}

export function requestIdentity(req: AnyReq): string {
  const forwarded = req.headers?.["x-forwarded-for"];
  const ip = typeof forwarded === "string"
    ? forwarded.split(",")[0].trim()
    : Array.isArray(forwarded)
      ? (forwarded[0] || "").split(",")[0].trim()
      : req.ip || req.socket?.remoteAddress || "unknown";
  return ip;
}

export function sanitizePublicInvite(inviteId: string, data: Record<string, any>) {
  const source = (data.publishedData && typeof data.publishedData === "object") ? data.publishedData : data;
  return {
    id: inviteId,
    slug: data.slug || inviteId,
    template: source.template || data.template || data.templateId || "minimal",
    status: data.status || (data.published ? "live" : "draft"),
    published: data.published === true || data.status === "live",
    publishedData: source,
    brideName: source.brideName || data.brideName || "",
    groomName: source.groomName || data.groomName || "",
    weddingDate: source.weddingDate || data.weddingDate || "",
    location: source.location || data.location || "",
    coverImage: source.coverImage || data.coverImage || null,
    events: Array.isArray(source.events) ? source.events : [],
    galleryImages: Array.isArray(source.galleryImages) ? source.galleryImages : [],
    viewsUsed: Number(data.viewsUsed || data.views || 0),
    viewsLimit: Number(data.viewsLimit || data.viewLimit || data.freeViews || 500),
    limitExceeded: Boolean(data.limitExceeded),
    updatedAt: data.updatedAt || null,
    publishedAt: data.publishedAt || null,
  };
}
