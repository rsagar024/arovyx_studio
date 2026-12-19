import { describe, expect, it } from "vitest";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { REQUEST_PATH, newestFirst, toSupportRequest, updateFields, type SupportRequestRow } from "../support";

const KEY = "a".repeat(64);
const PATH = `support_v2/${KEY}/requests/req1`;

describe("REQUEST_PATH", () => {
  it.each([PATH, `support_users/${KEY}/requests/abc_DEF-9`])("accepts %s", (path) => {
    expect(REQUEST_PATH.test(path)).toBe(true);
  });

  it.each([
    "support_limits/uid",
    `support_v2/${KEY}`,
    `other/${KEY}/requests/req1`,
    `support_v2/${KEY}/requests/req1/extra/x`,
    `support_v2/../requests/req1`,
    `support_v2/${KEY}/requests/`,
  ])("refuses %s", (path) => {
    expect(REQUEST_PATH.test(path)).toBe(false);
  });
});

describe("toSupportRequest", () => {
  it("reads every field the app writes", () => {
    const at = new Date("2026-12-01T10:00:00.000Z");
    const row = toSupportRequest(PATH, {
      subject: "Upload stuck",
      message: "It stays at 0% forever.",
      category: "bug",
      status: "inProgress",
      adminReply: "  Looking into it  ",
      uid: "anon",
      platform: "android",
      appVersion: "1.1.0",
      systemVersion: "14",
      deviceModel: "Pixel 8",
      createdAt: Timestamp.fromDate(at),
      updatedAt: Timestamp.fromDate(at),
    });
    expect(row).toEqual({
      path: PATH,
      id: "req1",
      ownerKey: KEY,
      legacy: false,
      subject: "Upload stuck",
      message: "It stays at 0% forever.",
      category: "bug",
      status: "inProgress",
      adminReply: "Looking into it",
      platform: "android",
      appVersion: "1.1.0",
      systemVersion: "14",
      deviceModel: "Pixel 8",
      createdAt: at.toISOString(),
      updatedAt: at.toISOString(),
    });
  });

  it("reads unknown values as pending / other, like the app", () => {
    const row = toSupportRequest(`support_users/${KEY}/requests/old`, { status: "done", category: 3, adminReply: " " });
    expect(row).toMatchObject({
      legacy: true,
      status: "pending",
      category: "other",
      adminReply: null,
      subject: "",
      createdAt: null,
    });
  });
});

describe("newestFirst", () => {
  const row = (path: string, createdAt: string | null) => ({ path, createdAt }) as SupportRequestRow;

  it("puts unsent requests on top, then newest first", () => {
    const rows = [row("a", "2026-01-01T00:00:00Z"), row("b", null), row("c", "2026-02-01T00:00:00Z")];
    expect(rows.sort(newestFirst).map((r) => r.path)).toEqual(["b", "c", "a"]);
  });
});

describe("updateFields", () => {
  it("always moves updatedAt", () => {
    expect(updateFields({ status: "success" })).toEqual({
      updatedAt: FieldValue.serverTimestamp(),
      status: "success",
    });
  });

  it("trims a reply and removes an empty one", () => {
    expect(updateFields({ adminReply: "  Fixed in 1.1.1 " }).adminReply).toBe("Fixed in 1.1.1");
    expect(updateFields({ adminReply: "   " }).adminReply).toEqual(FieldValue.delete());
  });
});
