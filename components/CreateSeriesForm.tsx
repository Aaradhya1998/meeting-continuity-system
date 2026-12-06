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
      <div>
        <label
          htmlFor="series-name"
          className="block text-sm font-medium text-[#4A3028]"
        >
          Series name
        </label>
        <div className="mt-1.5 flex flex-col gap-3 sm:flex-row">
          <input
            id="series-name"
            name="name"
            type="text"
            required
            maxLength={120}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Product Weekly"
            className="flex-1 rounded-md border border-[#967060] bg-[#F3FAFF] px-3 py-2 text-[15px] text-[#4A3028] placeholder:text-[#967060] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A9D8FF] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F3FAFF]"
          />
          <Button type="submit" loading={loading} loadingLabel="Creating…">
            Create series
          </Button>
        </div>
      </div>

      {error && (
        <p role="alert" className="text-sm text-[#B91C1C]">
          {error}
        </p>
      )}
    </form>
  );
}
