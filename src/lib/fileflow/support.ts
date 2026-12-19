/**
 * FileFlow support requests, as the app writes them (`lib/features/support`
 * in the fileflow repo):
 *
 * - `support_v2/{ownerKey}/requests/{id}`: current versions. `ownerKey` is a
 *   SHA-256 of the account's support secret, so every request of one account
 *   shares it.
 * - `support_users/{ownerKey}/requests/{id}`: older versions. The app's rules
 *   close these paths to every client, so a reply there is never seen by the
 *   user; they are listed so nothing gets lost.
 *
 * The app shows `status` and `adminReply`; support is the only one who changes
 * them (clients can only create `pending` requests). Unknown values read as
 * pending / other, like the app does.
 */
import "server-only";
import { FieldValue, Timestamp, type DocumentData, type Firestore } from "firebase-admin/firestore";

export const SUPPORT_STATUSES = ["pending", "inProgress", "rejected", "success"] as const;
export const SUPPORT_CATEGORIES = ["bug", "account", "billing", "feature", "other"] as const;
export type SupportStatus = (typeof SUPPORT_STATUSES)[number];
export type SupportCategory = (typeof SUPPORT_CATEGORIES)[number];

/** The longest reply; the app's own message limit. */
export const MAX_REPLY_LENGTH = 4000;

/** The only documents this code reads or changes. */
export const REQUEST_PATH = /^(support_v2|support_users)\/[A-Za-z0-9_-]{1,128}\/requests\/[A-Za-z0-9_-]{1,128}$/;

export interface SupportRequestRow {
  /** Full document path: the id the Studio API uses. */
  path: string;
  id: string;
  /** Who sent it: the same for every request of one FileFlow account. */
  ownerKey: string;
  /** Stored under the old `support_users` path, which the app can no longer read. */
  legacy: boolean;
  subject: string;
  message: string;
  category: SupportCategory;
  status: SupportStatus;
  adminReply: string | null;
  platform: string | null;
  appVersion: string | null;
  systemVersion: string | null;
  deviceModel: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
const iso = (v: unknown): string | null => (v instanceof Timestamp ? v.toDate().toISOString() : null);

function oneOf<T extends string>(values: readonly T[], v: unknown, fallback: T): T {
  return typeof v === "string" && (values as readonly string[]).includes(v) ? (v as T) : fallback;
}

export function toSupportRequest(path: string, data: DocumentData): SupportRequestRow {
  const [root, ownerKey = "", , id = ""] = path.split("/");
  return {
    path,
    id,
    ownerKey,
    legacy: root === "support_users",
    subject: typeof data.subject === "string" ? data.subject : "",
    message: typeof data.message === "string" ? data.message : "",
    category: oneOf(SUPPORT_CATEGORIES, data.category, "other"),
    status: oneOf(SUPPORT_STATUSES, data.status, "pending"),
    adminReply: str(data.adminReply),
    platform: str(data.platform),
    appVersion: str(data.appVersion),
    systemVersion: str(data.systemVersion),
    deviceModel: str(data.deviceModel),
    createdAt: iso(data.createdAt),
    updatedAt: iso(data.updatedAt),
  };
}

/** Newest first; one with no time yet (still being sent) on top. */
export function newestFirst(a: SupportRequestRow, b: SupportRequestRow): number {
  if (a.createdAt === b.createdAt) return a.path.localeCompare(b.path);
  if (!a.createdAt) return -1;
  if (!b.createdAt) return 1;
  return b.createdAt.localeCompare(a.createdAt);
}

/**
 * Every request, newest first. One collection-group read (no index needed
 * without a filter or order); FileFlow gets few requests, so they are sorted
 * here. Costs one Firestore read per request.
 */
export async function listSupportRequests(db: Firestore): Promise<SupportRequestRow[]> {
  const snap = await db.collectionGroup("requests").get();
  return snap.docs
    .filter((doc) => REQUEST_PATH.test(doc.ref.path))
    .map((doc) => toSupportRequest(doc.ref.path, doc.data()))
    .sort(newestFirst);
}

export class RequestNotFound extends Error {
  constructor() {
    super("That support request no longer exists.");
    this.name = "RequestNotFound";
  }
}

export interface SupportUpdate {
  status?: SupportStatus;
  /** Empty removes the reply (the app then shows none). */
  adminReply?: string;
}

/** The fields written for [update]: `updatedAt` always moves to now. */
export function updateFields(update: SupportUpdate): Record<string, unknown> {
  const fields: Record<string, unknown> = { updatedAt: FieldValue.serverTimestamp() };
  if (update.status !== undefined) fields.status = update.status;
  if (update.adminReply !== undefined) {
    const reply = update.adminReply.trim();
    fields.adminReply = reply ? reply : FieldValue.delete();
  }
  return fields;
}

/** Changes a request's status and/or reply, then reads it back. */
export async function updateSupportRequest(
  db: Firestore,
  path: string,
  update: SupportUpdate
): Promise<SupportRequestRow> {
  if (!REQUEST_PATH.test(path)) throw new RequestNotFound();
  const ref = db.doc(path);
  try {
    await ref.update(updateFields(update));
  } catch (err) {
    // gRPC NOT_FOUND: update() never creates a document.
    if ((err as { code?: unknown } | null)?.code === 5) throw new RequestNotFound();
    throw err;
  }
  const snap = await ref.get();
  if (!snap.exists) throw new RequestNotFound();
  return toSupportRequest(path, snap.data() ?? {});
}
