import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createServerClient } from "@supabase/ssr";
import { redirect } from "next/navigation";
import { signInWithPasswordAction } from "../app/actions/auth";
import {
  GET as getMembers,
  POST as postMembers,
} from "../app/api/series/[seriesId]/members/route";
import { POST as postExtract } from "../app/api/series/[seriesId]/meetings/[meetingId]/extract/route";
import { requireAccess } from "../lib/auth";
import { inviteOrFindUser } from "../lib/auth-admin";
import { extractMeeting } from "../lib/extract-service";
import type { Series } from "../lib/schema";
import { saveSeries } from "../lib/store";

vi.mock("../lib/auth", () => ({
  requireAccess: vi.fn(),
  getSessionEmail: vi.fn(),
}));

vi.mock("../lib/auth-admin", () => ({
  inviteOrFindUser: vi.fn(),
}));

vi.mock("../lib/extract-service", () => ({
  extractMeeting: vi.fn(),
}));

vi.mock("../lib/store", () => ({
  saveSeries: vi.fn(),
  getSeries: vi.fn(),
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn().mockResolvedValue({
    getAll: () => [],
    set: vi.fn(),
  }),
  headers: vi.fn().mockResolvedValue({
    get: () => null,
  }),
}));

vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
}));

const mockedRequireAccess = vi.mocked(requireAccess);
const mockedInviteOrFindUser = vi.mocked(inviteOrFindUser);
const mockedExtractMeeting = vi.mocked(extractMeeting);
const mockedSaveSeries = vi.mocked(saveSeries);
const mockedCreateServerClient = vi.mocked(createServerClient);
const mockedRedirect = vi.mocked(redirect);

const sampleSeries: Series = {
  id: "series-1",
  name: "Product Weekly",
  meetings: [
    {
      id: "meeting-1",
      title: "Kickoff",
      date: "2026-11-03",
      transcriptLines: [{ line: 1, text: "Alice: Hello." }],
      items: [],
      status: "extracted",
    },
  ],
  members: [{ email: "org@example.com", role: "organizer" }],
};

describe("route auth enforcement", () => {
  beforeEach(() => {
    mockedRequireAccess.mockReset();
    mockedInviteOrFindUser.mockReset();
    mockedSaveSeries.mockReset();
  });

  it("returns 401 when signed out", async () => {
    mockedRequireAccess.mockResolvedValueOnce({
      ok: false,
      status: 401,
      error: "Authentication required.",
    });

    const req = new Request(
      "http://localhost:3000/api/series/series-1/meetings/meeting-1/extract",
      { method: "POST" }
    );
    const res = await postExtract(req, {
      params: Promise.resolve({ seriesId: "series-1", meetingId: "meeting-1" }),
    });

    expect(res.status).toBe(401);
  });

  it("returns 404 for a non-member", async () => {
    mockedRequireAccess.mockResolvedValueOnce({
      ok: false,
      status: 404,
      error: "Series was not found.",
    });

    const req = new Request(
      "http://localhost:3000/api/series/series-1/meetings/meeting-1/extract",
      { method: "POST" }
    );
    const res = await postExtract(req, {
      params: Promise.resolve({ seriesId: "series-1", meetingId: "meeting-1" }),
    });

    expect(res.status).toBe(404);
  });

  it("returns 403 when a viewer attempts extract", async () => {
    mockedRequireAccess.mockResolvedValueOnce({
      ok: false,
      status: 403,
      error: "You do not have permission for this action.",
    });

    const req = new Request(
      "http://localhost:3000/api/series/series-1/meetings/meeting-1/extract",
      { method: "POST" }
    );
    const res = await postExtract(req, {
      params: Promise.resolve({ seriesId: "series-1", meetingId: "meeting-1" }),
    });

    expect(res.status).toBe(403);
  });

  it("returns 200 when a secretary calls extract", async () => {
    mockedRequireAccess.mockResolvedValueOnce({
      ok: true,
      email: "sec@example.com",
      role: "secretary",
      series: sampleSeries,
    });
    mockedExtractMeeting.mockResolvedValueOnce({
      ok: true,
      value: sampleSeries.meetings[0],
    });

    const req = new Request(
      "http://localhost:3000/api/series/series-1/meetings/meeting-1/extract",
      { method: "POST" }
    );
    const res = await postExtract(req, {
      params: Promise.resolve({ seriesId: "series-1", meetingId: "meeting-1" }),
    });

    expect(res.status).toBe(200);
  });

  it("allows an organizer to list and add members", async () => {
    mockedRequireAccess.mockResolvedValueOnce({
      ok: true,
      email: "org@example.com",
      role: "organizer",
      series: sampleSeries,
    });

    const getRes = await getMembers(
      new Request("http://localhost:3000/api/series/series-1/members"),
      { params: Promise.resolve({ seriesId: "series-1" }) }
    );
    expect(getRes.status).toBe(200);

    mockedRequireAccess.mockResolvedValueOnce({
      ok: true,
      email: "org@example.com",
      role: "organizer",
      series: sampleSeries,
    });
    mockedInviteOrFindUser.mockResolvedValueOnce({ ok: true, created: true });
    mockedSaveSeries.mockResolvedValueOnce({
      ok: true,
      value: {
        ...sampleSeries,
        members: [
          { email: "org@example.com", role: "organizer" },
          { email: "new@example.com", role: "member" },
        ],
      },
    });

    const postRes = await postMembers(
      new Request("http://localhost:3000/api/series/series-1/members", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "new@example.com", role: "member" }),
      }),
      { params: Promise.resolve({ seriesId: "series-1" }) }
    );
    expect(postRes.status).toBe(200);
    const body = (await postRes.json()) as { created: boolean };
    expect(body.created).toBe(true);
  });

  it("members route enforces organizer role (403), validates email (400), handles existing account, and protects last organizer (409)", async () => {
    // Non-organizer -> 403
    mockedRequireAccess.mockResolvedValueOnce({
      ok: false,
      status: 403,
      error: "You do not have permission for this action.",
    });
    const forbiddenRes = await postMembers(
      new Request("http://localhost:3000/api/series/series-1/members", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "a@example.com", role: "member" }),
      }),
      { params: Promise.resolve({ seriesId: "series-1" }) }
    );
    expect(forbiddenRes.status).toBe(403);

    // Invalid email -> 400
    mockedRequireAccess.mockResolvedValueOnce({
      ok: true,
      email: "org@example.com",
      role: "organizer",
      series: sampleSeries,
    });
    const badEmailRes = await postMembers(
      new Request("http://localhost:3000/api/series/series-1/members", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "not-an-email", role: "member" }),
      }),
      { params: Promise.resolve({ seriesId: "series-1" }) }
    );
    expect(badEmailRes.status).toBe(400);

    // Existing account -> membership added without invite (created: false)
    mockedRequireAccess.mockResolvedValueOnce({
      ok: true,
      email: "org@example.com",
      role: "organizer",
      series: sampleSeries,
    });
    mockedInviteOrFindUser.mockResolvedValueOnce({ ok: true, created: false });
    mockedSaveSeries.mockResolvedValueOnce({
      ok: true,
      value: {
        ...sampleSeries,
        members: [
          { email: "org@example.com", role: "organizer" },
          { email: "existing@example.com", role: "viewer" },
        ],
      },
    });
    const existingRes = await postMembers(
      new Request("http://localhost:3000/api/series/series-1/members", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "Existing@Example.com", role: "viewer" }),
      }),
      { params: Promise.resolve({ seriesId: "series-1" }) }
    );
    expect(existingRes.status).toBe(200);
    const existingBody = (await existingRes.json()) as { created: boolean };
    expect(existingBody.created).toBe(false);

    // Demoting/removing last organizer -> 409
    mockedRequireAccess.mockResolvedValueOnce({
      ok: true,
      email: "org@example.com",
      role: "organizer",
      series: sampleSeries,
    });
    const lastOrgRes = await postMembers(
      new Request("http://localhost:3000/api/series/series-1/members", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "org@example.com", role: "member" }),
      }),
      { params: Promise.resolve({ seriesId: "series-1" }) }
    );
    expect(lastOrgRes.status).toBe(409);
  });
});

describe("password login error consistency", () => {
  const originalUrl = process.env.SUPABASE_URL;
  const originalAnon = process.env.SUPABASE_ANON_KEY;

  beforeEach(() => {
    process.env.SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_ANON_KEY = "test-anon-key";
    mockedCreateServerClient.mockReset();
    mockedRedirect.mockClear();
  });

  afterEach(() => {
    if (originalUrl !== undefined) process.env.SUPABASE_URL = originalUrl;
    else delete process.env.SUPABASE_URL;

    if (originalAnon !== undefined) process.env.SUPABASE_ANON_KEY = originalAnon;
    else delete process.env.SUPABASE_ANON_KEY;
  });

  it("redirects with the exact same generic error for wrong password and unknown email", async () => {
    const signInWithPassword = vi
      .fn()
      .mockResolvedValueOnce({
        error: { message: "Invalid login credentials" },
      })
      .mockResolvedValueOnce({
        error: { message: "User not found" },
      });

    mockedCreateServerClient.mockReturnValue({
      auth: { signInWithPassword },
    } as never);

    const wrongPwForm = new FormData();
    wrongPwForm.set("email", "known@example.com");
    wrongPwForm.set("password", "wrongpass123");
    await expect(signInWithPasswordAction(wrongPwForm)).rejects.toThrow(
      "NEXT_REDIRECT:/login?error=invalid_credentials"
    );

    const unknownEmailForm = new FormData();
    unknownEmailForm.set("email", "unknown@example.com");
    unknownEmailForm.set("password", "somepass123");
    await expect(signInWithPasswordAction(unknownEmailForm)).rejects.toThrow(
      "NEXT_REDIRECT:/login?error=invalid_credentials"
    );
  });
});
