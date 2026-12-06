"use server";

import { createServerClient } from "@supabase/ssr";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

const EmailSchema = z.string().trim().email();
const PasswordSchema = z.string().min(8);

async function createAuthServerClient() {
  const url = process.env.SUPABASE_URL?.trim();
  const anonKey = process.env.SUPABASE_ANON_KEY?.trim();
  if (!url || !anonKey) {
    return null;
  }

  const cookieStore = await cookies();
  return createServerClient(url, anonKey, {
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
          // Ignored if headers are already sent.
        }
      },
    },
  });
}

export async function signInWithPasswordAction(formData: FormData) {
  const rawEmail = String(formData.get("email") ?? "");
  const rawPassword = String(formData.get("password") ?? "");

  const parsedEmail = EmailSchema.safeParse(rawEmail);
  if (!parsedEmail.success || rawPassword.length === 0) {
    redirect("/login?error=invalid_credentials");
  }

  const supabase = await createAuthServerClient();
  if (!supabase) {
    redirect("/login?error=config_missing");
  }

  const { error } = await supabase.auth.signInWithPassword({
    email: parsedEmail.data.toLowerCase(),
    password: rawPassword,
  });

  if (error) {
    redirect("/login?error=invalid_credentials");
  }

  redirect("/");
}

export async function forgotPasswordAction(formData: FormData) {
  const rawEmail = String(formData.get("email") ?? "");
  const parsedEmail = EmailSchema.safeParse(rawEmail);
  if (!parsedEmail.success) {
    redirect("/login?error=invalid_email");
  }

  const supabase = await createAuthServerClient();
  if (!supabase) {
    redirect("/login?error=config_missing");
  }

  const headerList = await headers();
  const host = headerList.get("x-forwarded-host") ?? headerList.get("host");
  const proto = headerList.get("x-forwarded-proto") ?? "http";
  const redirectTo = host
    ? `${proto}://${host}/auth/callback?next=/set-password`
    : undefined;

  await supabase.auth.resetPasswordForEmail(
    parsedEmail.data.toLowerCase(),
    redirectTo ? { redirectTo } : undefined
  );

  // Always show the same confirmation whether or not the account exists.
  redirect("/login?reset=1");
}

export async function setPasswordAction(formData: FormData) {
  const password = String(formData.get("password") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");

  const parsed = PasswordSchema.safeParse(password);
  if (!parsed.success) {
    redirect("/set-password?error=too_short");
  }

  if (password !== confirmPassword) {
    redirect("/set-password?error=mismatch");
  }

  const supabase = await createAuthServerClient();
  if (!supabase) {
    redirect("/set-password?error=config_missing");
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect("/login");
  }

  const { error } = await supabase.auth.updateUser({ password: parsed.data });
  if (error) {
    redirect("/set-password?error=update_failed");
  }

  redirect("/");
}

export async function signOutAction() {
  const supabase = await createAuthServerClient();
  if (supabase) {
    await supabase.auth.signOut();
  }
  redirect("/login");
}
