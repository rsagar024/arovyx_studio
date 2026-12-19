/**
 * Firebase Admin access to the FileFlow app's Firestore, where its users'
 * support requests live, as a named app (`"fileflow"`) so it never clashes
 * with the site's own database or the other apps.
 *
 * Credentials: `FILEFLOW_FIREBASE_SERVICE_ACCOUNT`, the Admin SDK key JSON on
 * one line, with the **Cloud Datastore User** role. A key for any other
 * project is refused, because this code changes what FileFlow's users see.
 * Initialised lazily on first use, Node runtime only.
 */
import "server-only";
import { cert, getApp, initializeApp, type App } from "firebase-admin/app";
import type { Firestore } from "firebase-admin/firestore";
import { configuredFirestore } from "@/lib/firestore";

export const FILEFLOW_PROJECT_ID = "file-flow-e29db";
const APP_NAME = "fileflow";
const ENV_NAME = "FILEFLOW_FIREBASE_SERVICE_ACCOUNT";

/** A 503 from the routes: retrying can't help until the key is set. */
export class FileFlowNotConfigured extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FileFlowNotConfigured";
  }
}

interface ServiceAccount {
  type?: string;
  project_id?: string;
  client_email?: string;
  private_key?: string;
}

function parseKey(raw: string | undefined): { key: ServiceAccount } | { problem: string } {
  if (!raw) return { problem: `Set ${ENV_NAME} (the Firebase Admin SDK key JSON on one line).` };
  let key: ServiceAccount | null;
  try {
    key = JSON.parse(raw) as ServiceAccount | null;
  } catch {
    return { problem: `${ENV_NAME} is not valid JSON (paste the key file on one line).` };
  }
  if (key?.type !== "service_account" || !key.private_key || !key.client_email) {
    return { problem: `${ENV_NAME} is not a service-account key.` };
  }
  if (key.project_id !== FILEFLOW_PROJECT_ID) {
    return { problem: `${ENV_NAME} is for project ${key.project_id ?? "(none)"}, not ${FILEFLOW_PROJECT_ID}.` };
  }
  return { key };
}

/** Why the key can't be used, or null when it can. Never contains the secret. */
export function keyProblem(raw = process.env[ENV_NAME]): string | null {
  const parsed = parseKey(raw);
  return "problem" in parsed ? parsed.problem : null;
}

let db: Firestore | null = null;

function fileFlowApp(): App {
  try {
    return getApp(APP_NAME);
  } catch {
    // not initialised yet
  }
  if (!process.env[ENV_NAME] && process.env.FIRESTORE_EMULATOR_HOST) {
    // Tests against the local emulator: no credentials needed.
    return initializeApp({ projectId: process.env.GCLOUD_PROJECT || "demo-arovyx" }, APP_NAME);
  }
  const parsed = parseKey(process.env[ENV_NAME]);
  if ("problem" in parsed) throw new FileFlowNotConfigured(parsed.problem);
  return initializeApp(
    {
      credential: cert({
        projectId: parsed.key.project_id,
        clientEmail: parsed.key.client_email,
        privateKey: parsed.key.private_key,
      }),
      projectId: FILEFLOW_PROJECT_ID,
    },
    APP_NAME
  );
}

/** FileFlow's Firestore. The Admin SDK bypasses the app's security rules. */
export function fileFlowDb(): Firestore {
  // Configured once per instance, however many chunks load this module (see configuredFirestore).
  db ??= configuredFirestore(fileFlowApp());
  return db;
}
