/** /api/admin/fileflow/* answers 401 without an admin session and never reaches Firebase. */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/session", () => ({ getSession: vi.fn(async () => null) }));
vi.mock("@/lib/fileflow/firebase", async (orig) => ({
  ...(await orig<typeof import("@/lib/fileflow/firebase")>()),
  fileFlowDb: () => {
    throw new Error("fileFlowDb() used without a session");
  },
}));

import * as requests from "@/app/api/admin/fileflow/requests/route";

const url = "http://localhost/api/admin/fileflow/requests";

describe("FileFlow API without a session", () => {
  it("GET requests is 401", async () => {
    expect((await requests.GET()).status).toBe(401);
  });

  it("PATCH requests is 401", async () => {
    const body = JSON.stringify({ path: `support_v2/${"a".repeat(64)}/requests/x`, status: "success" });
    expect((await requests.PATCH(new Request(url, { method: "PATCH", body }))).status).toBe(401);
  });
});
