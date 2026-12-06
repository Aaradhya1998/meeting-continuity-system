import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { can, roleFor, type Action, type Role } from "./access";
import { isValidId } from "./ids";
import type { Series } from "./schema";
import { getSeries } from "./store";

export type AccessResult =
  | { ok: true; email: string; role: Role; series: Series }
  | { ok: false; status: 401 | 403 | 404; error: string };

export async function getSessionEmail(): Promise<string | null> {
  const url = process.env.SUPABASE_URL?.trim();
  const anonKey = process.env.SUPABASE_ANON_KEY?.trim();
  if (!url || !anonKey) {
    return null;
  }

  try {
    const cookieStore = await cookies();
    const supabase = createServerClient(url, anonKey, {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            for (const { name, value, options } of cookiesToSet) {
              cookieStore.set(name, value, options);
            }
          } catch {
            // Cookie writes from Server Components are ignored; proxy handles refresh.
          }
        },
      },
    });

    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user?.email) {
      return null;
    }

    return data.user.email.trim().toLowerCase();
  } catch {
    return null;
  }
}

export async function requireAccess(
  seriesId: string,
  action: Action
): Promise<AccessResult> {
  const email = await getSessionEmail();
  if (!email) {
    return {
      ok: false,
      status: 401,
      error: "Authentication required.",
    };
  }

  if (!isValidId(seriesId)) {
    return {
      ok: false,
      status: 404,
      error: "Series was not found.",
    };
  }

  const seriesResult = await getSeries(seriesId);
  if (!seriesResult.ok) {
    return {
      ok: false,
      status: 404,
      error: "Series was not found.",
    };
  }

  const role = roleFor(seriesResult.value, email);
  if (!role) {
    return {
      ok: false,
      status: 404,
      error: "Series was not found.",
    };
  }

  if (!can(role, action)) {
    return {
      ok: false,
      status: 403,
      error: "You do not have permission for this action.",
    };
  }

  return {
    ok: true,
    email,
    role,
    series: seriesResult.value,
  };
}
