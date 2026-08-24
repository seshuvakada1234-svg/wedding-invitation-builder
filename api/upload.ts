import { VercelRequest, VercelResponse } from "@vercel/node";
import formidable from "formidable";
import fs from "fs";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { verifyUser } from "../src/lib/authServer.js";
import { adminDb } from "../src/lib/firebaseAdmin.js";
import { applyCors, buildStorageKey, cleanEnv, isValidInviteId, MAX_UPLOAD_SIZE_BYTES, validateUpload } from "../src/lib/security.js";

export const config = { api: { bodyParser: false } };

let client: S3Client | null = null;

function getR2Client() {
  if (client) return client;
  const endpoint = cleanEnv(process.env.R2_ENDPOINT);
  const accessKeyId = cleanEnv(process.env.R2_ACCESS_KEY_ID);
  const secretAccessKey = cleanEnv(process.env.R2_SECRET_ACCESS_KEY);
  if (!endpoint || !accessKeyId || !secretAccessKey) {
    throw new Error("R2_NOT_CONFIGURED");
  }
  client = new S3Client({
    region: "auto",
    endpoint,
    credentials: { accessKeyId, secretAccessKey },
  });
  return client;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  applyCors(req as any, res as any, "POST,OPTIONS");
  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ success: false, error: "Method not allowed" });

  try {
    const uid = await verifyUser(req as any);
    const form = formidable({ maxFileSize: MAX_UPLOAD_SIZE_BYTES, maxTotalFileSize: MAX_UPLOAD_SIZE_BYTES, allowEmptyFiles: false });
    const [fields, files] = await form.parse(req as any);
    const uploadedFile = files.file || files.image || files.photo || files.coverImage || files.gallery;
    const file = Array.isArray(uploadedFile) ? uploadedFile[0] : uploadedFile;
    if (!file) return res.status(400).json({ success: false, error: "No file uploaded" });

    const inviteId = Array.isArray(fields.inviteId) ? fields.inviteId[0] : fields.inviteId;
    if (!isValidInviteId(inviteId)) return res.status(400).json({ success: false, error: "INVALID_INVITE_ID" });

    const inviteDoc = await adminDb.collection("invites").doc(inviteId).get();
    if (!inviteDoc.exists) return res.status(404).json({ success: false, error: "Invite not found" });
    if (inviteDoc.data()?.userId !== uid) return res.status(403).json({ success: false, error: "FORBIDDEN" });

    const validation = validateUpload(file);
    if (!validation.valid) return res.status(400).json({ success: false, error: validation.error });

    const bucket = cleanEnv(process.env.R2_BUCKET);
    const endpoint = cleanEnv(process.env.R2_ENDPOINT);
    const publicBase = cleanEnv(process.env.R2_PUBLIC_URL).replace(/\/$/, "");
    if (!bucket || !endpoint) return res.status(500).json({ success: false, error: "R2_NOT_CONFIGURED" });

    const key = buildStorageKey(uid, inviteId, file.mimetype || "", file.originalFilename || "upload");
    await getR2Client().send(new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: fs.readFileSync(file.filepath),
      ContentType: file.mimetype || "application/octet-stream",
    }));

    const url = publicBase ? `${publicBase}/${key}` : `${endpoint}/${bucket}/${key}`;
    return res.status(200).json({ success: true, key, url });
  } catch (error: any) {
    if (error?.message === "UNAUTHENTICATED") {
      return res.status(401).json({ success: false, error: "UNAUTHENTICATED" });
    }
    return res.status(500).json({ success: false, error: "Upload failed" });
  }
}
