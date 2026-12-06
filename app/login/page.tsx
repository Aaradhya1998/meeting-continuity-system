import { Suspense } from "react";
import {
  forgotPasswordAction,
  signInWithPasswordAction,
} from "@/app/actions/auth";
import { Button } from "@/components/Button";

async function LoginFeedback({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<{ reset?: string; error?: string }>;
}) {
  const params = await searchParamsPromise;
  const resetSent = params.reset === "1";
  const error = params.error;

  const errorMessage =
    error === "invalid_credentials"
      ? "Email or password is incorrect."
      : error === "invalid_email"
        ? "Please enter a valid email address."
        : error === "config_missing"
          ? "Sign-in is not configured."
          : error === "auth_failed"
            ? "Sign-in link expired or was invalid."
            : error === "rate_limited"
              ? "Too many attempts. Please try again later."
              : null;

  return (
    <>
      {resetSent && (
        <p className="rounded-md border border-mocha/30 bg-cloud p-3 text-sm text-cocoa">
          If that email has an account, a reset link is on its way.
        </p>
      )}

      {errorMessage && (
        <p role="alert" className="text-sm text-overdue">
          {errorMessage}
        </p>
      )}
    </>
  );
}

export default function LoginPage(context: {
  searchParams: Promise<{ reset?: string; error?: string }>;
}) {
  return (
    <main className="mx-auto max-w-[480px] px-4 py-12 sm:px-6">
      <div className="space-y-6 rounded-lg border border-mocha/40 bg-surface p-6">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold text-cocoa">Sign in</h1>
          <p className="text-[15px] text-cocoa/80">
            Sign in with your invited email and password.
          </p>
        </div>

        <form action={signInWithPasswordAction} className="space-y-4">
          <div>
            <label
              htmlFor="login-email"
              className="block text-sm font-medium text-cocoa"
            >
              Email
            </label>
            <input
              id="login-email"
              name="email"
              type="email"
              required
              autoComplete="email"
              placeholder="you@example.com"
              className="mt-1.5 w-full rounded-md border border-mocha bg-surface px-3 py-2 text-[15px] text-cocoa placeholder:text-mocha focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
            />
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="block text-sm font-medium text-cocoa"
            >
              Password
            </label>
            <input
              id="login-password"
              name="password"
              type="password"
              required
              autoComplete="current-password"
              className="mt-1.5 w-full rounded-md border border-mocha bg-surface px-3 py-2 text-[15px] text-cocoa focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
            />
          </div>

          <Button type="submit" variant="primary" className="w-full">
            Sign in
          </Button>
        </form>

        <Suspense fallback={null}>
          <LoginFeedback searchParamsPromise={context.searchParams} />
        </Suspense>

        <details className="border-t border-mocha/20 pt-4">
          <summary className="cursor-pointer rounded text-sm font-medium text-denim hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky focus-visible:ring-offset-2 focus-visible:ring-offset-surface">
            Forgot password?
          </summary>
          <form action={forgotPasswordAction} className="mt-3 space-y-3">
            <div>
              <label
                htmlFor="reset-email"
                className="block text-sm font-medium text-cocoa"
              >
                Email
              </label>
              <input
                id="reset-email"
                name="email"
                type="email"
                required
                autoComplete="email"
                placeholder="you@example.com"
                className="mt-1.5 w-full rounded-md border border-mocha bg-surface px-3 py-2 text-[15px] text-cocoa placeholder:text-mocha focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
              />
            </div>
            <Button type="submit" variant="secondary" className="w-full">
              Send reset link
            </Button>
          </form>
        </details>
      </div>
    </main>
  );
}
