import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { setPasswordAction } from "@/app/actions/auth";
import { Button } from "@/components/Button";
import { getSessionEmail } from "@/lib/auth";

async function SetPasswordContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<{ error?: string }>;
}) {
  await connection();
  const email = await getSessionEmail();
  if (!email) {
    redirect("/login");
  }

  const params = await searchParamsPromise;
  const error = params.error;

  const errorMessage =
    error === "too_short"
      ? "Password must be at least 8 characters."
      : error === "mismatch"
        ? "Passwords do not match."
        : error === "config_missing"
          ? "Password update is not configured."
          : error === "update_failed"
            ? "Could not update password. Please try again."
            : error === "rate_limited"
              ? "Too many attempts. Please try again later."
              : null;

  return (
    <div className="space-y-6 rounded-lg border border-mocha/40 bg-surface p-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold text-cocoa">Set password</h1>
        <p className="text-[15px] text-cocoa/80">
          Choose a password of at least 8 characters.
        </p>
      </div>

      <form action={setPasswordAction} className="space-y-4">
        <div>
          <label
            htmlFor="new-password"
            className="block text-sm font-medium text-cocoa"
          >
            New password
          </label>
          <input
            id="new-password"
            name="password"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            className="mt-1.5 w-full rounded-md border border-mocha bg-surface px-3 py-2 text-[15px] text-cocoa focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
          />
        </div>

        <div>
          <label
            htmlFor="confirm-password"
            className="block text-sm font-medium text-cocoa"
          >
            Confirm password
          </label>
          <input
            id="confirm-password"
            name="confirmPassword"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            className="mt-1.5 w-full rounded-md border border-mocha bg-surface px-3 py-2 text-[15px] text-cocoa focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
          />
        </div>

        <Button type="submit" variant="primary" className="w-full">
          Save password
        </Button>
      </form>

      {errorMessage && (
        <p role="alert" className="text-sm text-overdue">
          {errorMessage}
        </p>
      )}
    </div>
  );
}

export default function SetPasswordPage(context: {
  searchParams: Promise<{ error?: string }>;
}) {
  return (
    <main className="mx-auto max-w-[480px] px-4 py-12 sm:px-6">
      <Suspense
        fallback={<p className="text-[15px] text-cocoa/80">Loading…</p>}
      >
        <SetPasswordContent searchParamsPromise={context.searchParams} />
      </Suspense>
    </main>
  );
}
