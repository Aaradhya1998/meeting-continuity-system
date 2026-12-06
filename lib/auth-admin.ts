import { createClient } from "@supabase/supabase-js";

export type AuthAdminErrorCode = "CONFIG_MISSING" | "INVITE_FAILED";

export type AuthAdminError = {
  code: AuthAdminErrorCode;
  message: string;
};

export type AuthAdminResult =
  | { ok: true; created: boolean }
  | { ok: false; error: AuthAdminError };

function isAlreadyRegisteredError(err: {
  code?: string;
  status?: number;
  message?: string;
}): boolean {
  if (err.code === "email_exists" || err.code === "user_already_exists") {
    return true;
  }
  const msg = err.message ?? "";
  return /already\s*(?:been\s*)?registered|already\s*exists/i.test(msg);
}

export async function inviteOrFindUser(
  email: string,
  redirectTo?: string
): Promise<AuthAdminResult> {
  const url = process.env.SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!url || !serviceRoleKey) {
    return {
      ok: false,
      error: {
        code: "CONFIG_MISSING",
        message: "Auth configuration is missing.",
      },
    };
  }

  try {
    const supabase = createClient(url, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    const normalizedEmail = email.trim().toLowerCase();
    const { error } = await supabase.auth.admin.inviteUserByEmail(
      normalizedEmail,
      redirectTo ? { redirectTo } : undefined
    );

    if (!error) {
      return { ok: true, created: true };
    }

    if (isAlreadyRegisteredError(error)) {
      return { ok: true, created: false };
    }

    return {
      ok: false,
      error: {
        code: "INVITE_FAILED",
        message: "Could not send invite.",
      },
    };
  } catch {
    return {
      ok: false,
      error: {
        code: "INVITE_FAILED",
        message: "Could not send invite.",
      },
    };
  }
}
