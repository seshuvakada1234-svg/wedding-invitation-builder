
import { adminAuth } from "./firebaseAdmin.js";
import { isAdminUser } from "./auth.js";

type AnyReq = { headers?: Record<string, string | string[] | undefined> };

function getBearerToken(req: AnyReq): string {
  const raw = req.headers?.authorization;
  const header = Array.isArray(raw) ? raw[0] : raw;
  if (!header || !header.startsWith("Bearer ")) {
    throw new Error("UNAUTHENTICATED");
  }
  const token = header.slice("Bearer ".length).trim();
  if (!token) {
    throw new Error("UNAUTHENTICATED");
  }
  return token;
}

export async function verifyUser(req: any): Promise<string> {
  const token = getBearerToken(req);
  try {
    const decodedToken = await adminAuth.verifyIdToken(token);
    return decodedToken.uid;
  } catch {
    throw new Error("UNAUTHENTICATED");
  }
}

export async function verifyAdmin(req: any): Promise<string> {
  const token = getBearerToken(req);
  try {
    const decodedToken = await adminAuth.verifyIdToken(token);
    if (!isAdminUser(decodedToken.email)) {
      throw new Error("UNAUTHORIZED");
    }
    return decodedToken.uid;
  } catch (error: any) {
    if (error.message === "UNAUTHORIZED") {
      throw new Error("UNAUTHORIZED");
    }
    throw new Error("UNAUTHENTICATED");
  }
}
