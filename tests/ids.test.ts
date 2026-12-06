import { describe, expect, it } from "vitest";
import { assertValidId, InvalidIdError, isValidId } from "../lib/ids";

describe("isValidId", () => {
  it("accepts valid alphanumeric, underscore, and hyphen IDs", () => {
    expect(isValidId("series-1")).toBe(true);
    expect(isValidId("meeting_2026_12_06")).toBe(true);
    expect(isValidId("A")).toBe(true);
    expect(isValidId("a".repeat(64))).toBe(true);
  });

  it("rejects path traversal, empty strings, overlong strings, slashes, and spaces", () => {
    expect(isValidId("../etc")).toBe(false);
    expect(isValidId("")).toBe(false);
    expect(isValidId("a".repeat(65))).toBe(false);
    expect(isValidId("foo/bar")).toBe(false);
    expect(isValidId("foo\\bar")).toBe(false);
    expect(isValidId("has space")).toBe(false);
  });
});

describe("assertValidId", () => {
  it("returns the ID when valid", () => {
    expect(assertValidId("valid_id-1")).toBe("valid_id-1");
  });

  it("throws InvalidIdError when invalid", () => {
    expect(() => assertValidId("../etc")).toThrow(InvalidIdError);
    expect(() => assertValidId("")).toThrow(InvalidIdError);
  });
});
