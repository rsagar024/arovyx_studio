import { z } from "zod";
import { jsonError, jsonOk, zodErrorDetails, zodErrorMessage } from "@/lib/api";
import { getSession } from "@/lib/session";
import { FILEFLOW_PROJECT_ID, fileFlowDb, keyProblem } from "@/lib/fileflow/firebase";
import { errorResponse, readJson } from "@/lib/fileflow/http";
import {
  MAX_REPLY_LENGTH,
  REQUEST_PATH,
  SUPPORT_STATUSES,
  listSupportRequests,
  updateSupportRequest,
} from "@/lib/fileflow/support";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/admin/fileflow/requests — every FileFlow support request, newest
 * first, plus the key check (no Firebase call when the key is unusable).
 */
export async function GET() {
  if (!(await getSession())) return jsonError(401, "Unauthorized");
  const problem = keyProblem();
  if (problem && !process.env.FIRESTORE_EMULATOR_HOST) {
    return jsonOk({ projectId: FILEFLOW_PROJECT_ID, keyProblem: problem, requests: [] });
  }
  try {
    const requests = await listSupportRequests(fileFlowDb());
    return jsonOk({ projectId: FILEFLOW_PROJECT_ID, keyProblem: null, requests });
  } catch (err) {
    return errorResponse(err);
  }
}

const patchSchema = z
  .object({
    path: z.string().regex(REQUEST_PATH, "not a FileFlow support request"),
    status: z.enum(SUPPORT_STATUSES).optional(),
    adminReply: z.string().max(MAX_REPLY_LENGTH, `at most ${MAX_REPLY_LENGTH} characters`).optional(),
  })
  .refine((body) => body.status !== undefined || body.adminReply !== undefined, {
    message: "Nothing to change: send status and/or adminReply.",
  });

/** PATCH — { path, status?, adminReply? }: what the user sees in the app. */
export async function PATCH(req: Request) {
  if (!(await getSession())) return jsonError(401, "Unauthorized");
  try {
    const parsed = patchSchema.safeParse(await readJson(req));
    if (!parsed.success) return jsonError(400, zodErrorMessage(parsed.error), zodErrorDetails(parsed.error));
    const { path, ...update } = parsed.data;
    return jsonOk({ request: await updateSupportRequest(fileFlowDb(), path, update) });
  } catch (err) {
    return errorResponse(err);
  }
}
