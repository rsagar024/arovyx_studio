/** Error → response mapping shared by the FileFlow API routes. */
import "server-only";
import { jsonError, quotaMessage } from "@/lib/api";
import { FileFlowNotConfigured } from "./firebase";
import { RequestNotFound } from "./support";

export class BadRequest extends Error {}

export function errorResponse(err: unknown) {
  if (err instanceof BadRequest) return jsonError(400, err.message);
  if (err instanceof RequestNotFound) return jsonError(404, err.message);
  if (err instanceof FileFlowNotConfigured) return jsonError(503, err.message);
  const quota = quotaMessage(err);
  if (quota) return jsonError(503, `FileFlow: ${quota}`);
  console.error("[fileflow]", err);
  return jsonError(500, `FileFlow: ${err instanceof Error ? err.message : "Unexpected error."}`);
}

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new BadRequest("Request body must be valid JSON.");
  }
}
