import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createServerClient } from "@supabase/ssr";
import { proxy } from "../proxy";

vi.mock("@supabase/ssr", () => ({
  createServerClient: vi.fn(),
}));

const mockedCreateServerClient = vi.mocked(createServerClient);

describe("proxy", () => {
  const originalUrl = process.env.SUPABASE_URL;
  const originalAnon = process.env.SUPABASE_ANON_KEY;

  beforeEach(() => {
    mockedCreateServerClient.mockReset();
    process.env.SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_ANON_KEY = "test-anon-key";
  });

  afterEach(() => {
    if (originalUrl !== undefined) process.env.SUPABASE_URL = originalUrl;
    else delete process.env.SUPABASE_URL;
    if (originalAnon !== undefined) process.env.SUPABASE_ANON_KEY = originalAnon;
    else delete process.env.SUPABASE_ANON_KEY;
  });

  it("allows /api/health without calling Supabase auth", async () => {
    const req = new NextRequest("http://localhost:3000/api/health");
    const res = await proxy(req);
    expect(res.status).toBe(200);
    expect(mockedCreateServerClient).not.toHaveBeenCalled();
  });

  it("redirects unauthenticated page requests to /login", async () => {
    mockedCreateServerClient.mockReturnValue({
      auth: {
        getUser: vi.fn().mockResolvedValue({ data: { user: null } }),
      },
    } as unknown as ReturnType<typeof createServerClient>);

    const req = new NextRequest("http://localhost:3000/");
    const res = await proxy(req);
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost:3000/login");
  });

  it("refreshes session cookies onto the response for authenticated users", async () => {
    mockedCreateServerClient.mockImplementation((_url, _key, options) => {
      return {
        auth: {
          getUser: vi.fn().mockImplementation(async () => {
            options.cookies.setAll?.(
              [
                { name: "sb-access-token", value: "refreshed-token", options: { path: "/" } },
              ],
              {}
            );
            return { data: { user: { id: "user-1" } } };
          }),
        },
      } as unknown as ReturnType<typeof createServerClient>;
    });

    const req = new NextRequest("http://localhost:3000/");
    const res = await proxy(req);
    expect(res.status).toBe(200);
    expect(res.cookies.get("sb-access-token")?.value).toBe("refreshed-token");
  });
});
