import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { inviteOrFindUser } from "../lib/auth-admin";

vi.mock("@supabase/supabase-js", () => ({
  createClient: vi.fn(),
}));

const mockedCreateClient = vi.mocked(createClient);

describe("inviteOrFindUser", () => {
  const originalUrl = process.env.SUPABASE_URL;
  const originalKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  beforeEach(() => {
    mockedCreateClient.mockReset();
    process.env.SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role-key";
  });

  afterEach(() => {
    if (originalUrl !== undefined) process.env.SUPABASE_URL = originalUrl;
    else delete process.env.SUPABASE_URL;

    if (originalKey !== undefined) {
      process.env.SUPABASE_SERVICE_ROLE_KEY = originalKey;
    } else {
      delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    }
  });

  it("returns created: true for a new email", async () => {
    const inviteUserByEmail = vi.fn().mockResolvedValueOnce({ error: null });
    mockedCreateClient.mockReturnValueOnce({
      auth: { admin: { inviteUserByEmail } },
    } as never);

    const res = await inviteOrFindUser(
      "NewUser@Example.com",
      "http://localhost:3000/auth/callback?next=/set-password"
    );

    expect(res).toEqual({ ok: true, created: true });
    expect(inviteUserByEmail).toHaveBeenCalledWith("newuser@example.com", {
      redirectTo: "http://localhost:3000/auth/callback?next=/set-password",
    });
  });

  it("returns created: false when the user is already registered", async () => {
    const inviteUserByEmail = vi.fn().mockResolvedValueOnce({
      error: {
        code: "email_exists",
        message: "A user with this email address has already been registered",
      },
    });
    mockedCreateClient.mockReturnValueOnce({
      auth: { admin: { inviteUserByEmail } },
    } as never);

    const res = await inviteOrFindUser("existing@example.com");
    expect(res).toEqual({ ok: true, created: false });
  });

  it("returns a generic error code and no raw detail on other errors", async () => {
    const inviteUserByEmail = vi.fn().mockResolvedValueOnce({
      error: {
        code: "unexpected_failure",
        message: "internal database constraint xyz",
      },
    });
    mockedCreateClient.mockReturnValueOnce({
      auth: { admin: { inviteUserByEmail } },
    } as never);

    const res = await inviteOrFindUser("fail@example.com");
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.code).toBe("INVITE_FAILED");
      expect(res.error.message).not.toContain("xyz");
      expect(res.error.message).not.toContain("fail@example.com");
    }
  });
});
