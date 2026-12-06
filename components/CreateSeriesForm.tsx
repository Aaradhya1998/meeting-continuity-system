"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "./Button";

export function CreateSeriesForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;

    setLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/series", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const data = (await response.json()) as { error?: string };

      if (!response.ok) {
        setError(data.error ?? "Could not create series.");
        return;
      }

      setName("");
      router.refresh();
    } catch {
      setError("Network error while creating series.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <input
          id="series-name"
          name="name"
          type="text"
          aria-label="Series name"
          required
          maxLength={120}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Product Weekly"
          className="min-w-0 flex-1 rounded-md border border-mocha bg-surface px-3 py-2 text-[15px] text-cocoa placeholder:text-mocha focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
        />
        <Button type="submit" loading={loading} loadingLabel="Creating…">
          Create series
        </Button>
      </div>

      {error && (
        <p role="alert" className="text-sm text-cocoa">
          {error}
        </p>
      )}
    </form>
  );
}
