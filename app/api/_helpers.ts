import { NextResponse } from "next/server";
import type { z } from "zod";
import { isValidId } from "@/lib/ids";
import type { StoreError } from "@/lib/store";

export function jsonError(status: number, error: string) {
  return NextResponse.json({ error }, { status });
}

export function validateIdParam(id: string, label: string): NextResponse | null {
  if (!isValidId(id)) {
    return jsonError(400, `Invalid ${label}.`);
  }
  return null;
}

export function storeErrorResponse(error: StoreError): NextResponse {
  if (error.code === "INVALID_ID") {
    return jsonError(400, error.message);
  }
  if (error.code === "NOT_FOUND") {
    return jsonError(404, error.message);
  }
  if (error.code === "CONFLICT") {
    return jsonError(409, error.message);
  }
  return jsonError(500, "A storage error occurred. Please try again.");
}

export async function parseBody<T>(
  request: Request,
  schema: z.ZodType<T>
): Promise<
  { ok: true; value: T } | { ok: false; response: NextResponse }
> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return {
      ok: false,
      response: jsonError(400, "Request body must be valid JSON."),
    };
  }

  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      response: jsonError(400, "Invalid request payload."),
    };
  }

  return { ok: true, value: parsed.data };
}
