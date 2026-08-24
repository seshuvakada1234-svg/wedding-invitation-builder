import { VercelRequest, VercelResponse } from "@vercel/node";
import { S3Client, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { verifyUser } from "../src/lib/authServer.js";
import { adminDb } from "../src/lib/firebaseAdmin.js";
import { applyCors, cleanEnv, parseStorageKey } from "../src/lib/security.js";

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
  applyCors(req as any, res as any, "DELETE,OPTIONS");
  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "DELETE") return res.status(405).json({ success: false, error: "Method not allowed" });

  try {
    const uid = await verifyUser(req as any);
    const key = req.body?.key;
    const parsed = parseStorageKey(key);
    if (!parsed) return res.status(400).json({ success: false, error: "INVALID_STORAGE_KEY" });
    if (parsed.uid !== uid) return res.status(403).json({ success: false, error: "FORBIDDEN" });

    const inviteDoc = await adminDb.collection("invites").doc(parsed.inviteId).get();
    if (!inviteDoc.exists) return res.status(404).json({ success: false, error: "Invite not found" });
    if (inviteDoc.data()?.userId !== uid) return res.status(403).json({ success: false, error: "FORBIDDEN" });

    const bucket = cleanEnv(process.env.R2_BUCKET);
    if (!bucket) return res.status(500).json({ success: false, error: "R2_NOT_CONFIGURED" });
    await getR2Client().send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
    return res.status(200).json({ success: true });
  } catch (error: any) {
    if (error?.message === "UNAUTHENTICATED") {
      return res.status(401).json({ success: false, error: "UNAUTHENTICATED" });
    }
    return res.status(500).json({ success: false, error: "Delete failed" });
  }
}
