"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export function AddressForm({ initial = "", compact = false }: { initial?: string; compact?: boolean }) {
  const router = useRouter();
  const [value, setValue] = useState(initial);
  const [error, setError] = useState<string | null>(null);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const a = value.trim();
        if (!BASE58.test(a)) {
          setError("That doesn't look like a Solana address.");
          return;
        }
        setError(null);
        router.push(`/wallet/${a}`);
      }}
      className="w-full"
    >
      <div className="flex gap-2">
        <label htmlFor="addr" className="sr-only">
          Solana wallet address
        </label>
        <input
          id="addr"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Paste a Solana wallet address"
          spellCheck={false}
          autoComplete="off"
          className={`num min-w-0 flex-1 rounded-md border border-line bg-panel px-3 text-sm outline-none placeholder:text-muted focus:border-muted ${compact ? "h-9" : "h-11"}`}
        />
        <button
          type="submit"
          className={`rounded-md bg-ink px-4 text-sm font-medium text-bg hover:opacity-90 ${compact ? "h-9" : "h-11"}`}
        >
          Check
        </button>
      </div>
      {error && <p className="mt-2 text-xs text-trapped">{error}</p>}
    </form>
  );
}
