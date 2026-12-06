import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createClient } from "@supabase/supabase-js";
import * as supabaseStore from "../lib/store-supabase";

vi.mock("@supabase/supabase-js", () => ({
  createClient: vi.fn(),
}));

const mockedCreateClient = vi.mocked(createClient);

describe("store-supabase", () => {
  const originalUrl = process.env.SUPABASE_URL;
  const originalKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const originalBackend = process.env.STORE_BACKEND;

  beforeEach(() => {
    mockedCreateClient.mockReset();
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    delete process.env.STORE_BACKEND;
  });

  afterEach(() => {
    if (originalUrl !== undefined) process.env.SUPABASE_URL = originalUrl;
    else delete process.env.SUPABASE_URL;

    if (originalKey !== undefined) {
      process.env.SUPABASE_SERVICE_ROLE_KEY = originalKey;
    } else {
      delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    }

    if (originalBackend !== undefined) {
      process.env.STORE_BACKEND = originalBackend;
    } else {
      delete process.env.STORE_BACKEND;
    }

    vi.resetModules();
    vi.restoreAllMocks();
  });

  it("returns CONFIG_MISSING when SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is missing", async () => {
    const res = await supabaseStore.listSeries();
    expect(res).toEqual({
      ok: false,
      error: {
        code: "CONFIG_MISSING",
        message: "Storage configuration is missing.",
      },
    });
    expect(mockedCreateClient).not.toHaveBeenCalled();

    process.env.SUPABASE_URL = "https://example.supabase.co";
    const resNoKey = await supabaseStore.getSeries("valid-id");
    expect(resNoKey.ok).toBe(false);
    if (!resNoKey.ok) {
      expect(resNoKey.error.code).toBe("CONFIG_MISSING");
    }
    expect(mockedCreateClient).not.toHaveBeenCalled();
  });

  it("rejects an invalid ID before creating any Supabase client", async () => {
    process.env.SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role-key";

    const getRes = await supabaseStore.getSeries("../etc");
    expect(getRes.ok).toBe(false);
    if (!getRes.ok) {
      expect(getRes.error.code).toBe("INVALID_ID");
    }

    const saveRes = await supabaseStore.saveSeries({
      id: "bad/id",
      name: "Bad",
      meetings: [],
    });
    expect(saveRes.ok).toBe(false);
    if (!saveRes.ok) {
      expect(saveRes.error.code).toBe("INVALID_ID");
    }

    expect(mockedCreateClient).not.toHaveBeenCalled();
  });

  it("dispatches to JSON store by default and Supabase store when STORE_BACKEND=supabase", async () => {
    vi.resetModules();

    const jsonGetSeries = vi.fn().mockResolvedValue({
      ok: true,
      value: { id: "s-1", name: "JSON", meetings: [] },
    });
    const supabaseGetSeries = vi.fn().mockResolvedValue({
      ok: true,
      value: { id: "s-1", name: "Supabase", meetings: [] },
    });

    vi.doMock("../lib/store-json", () => ({
      readStore: vi.fn(),
      writeStore: vi.fn(),
      getSeries: jsonGetSeries,
      saveSeries: vi.fn(),
      listSeries: vi.fn(),
      applyReconciliationToStore: vi.fn(),
    }));

    vi.doMock("../lib/store-supabase", () => ({
      readStore: vi.fn(),
      writeStore: vi.fn(),
      getSeries: supabaseGetSeries,
      saveSeries: vi.fn(),
      listSeries: vi.fn(),
      applyReconciliationToStore: vi.fn(),
    }));

    const store = await import("../lib/store");

    delete process.env.STORE_BACKEND;
    const defaultResult = await store.getSeries("s-1");
    expect(defaultResult.ok).toBe(true);
    expect(jsonGetSeries).toHaveBeenCalledWith("s-1", undefined);
    expect(supabaseGetSeries).not.toHaveBeenCalled();

    process.env.STORE_BACKEND = "supabase";
    const supaResult = await store.getSeries("s-1");
    expect(supaResult.ok).toBe(true);
    expect(supabaseGetSeries).toHaveBeenCalledWith("s-1", undefined);
  });
});
