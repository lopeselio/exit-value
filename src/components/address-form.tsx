"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export function AddressForm({ initial = "" }: { initial?: string; compact?: boolean }) {
  const router = useRouter();
  const [value, setValue] = useState(initial);
  const [error, setError] = useState<string | null>(null);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const a = value.trim();
        if (!BASE58.test(a)) {
          setError("Paste a Solana wallet or token address (32–44 characters).");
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
          className="num h-12 min-w-0 flex-1 rounded-lg border-2 border-ink/80 bg-panel px-3 text-[15px] outline-none placeholder:text-muted focus:border-exit"
        />
        <button type="submit" className="h-12 rounded-lg bg-ink px-5 text-[15px] font-extrabold text-panel hover:bg-exit-deep">
          Check exits
        </button>
      </div>
      {error && <p className="mt-2 text-sm text-trapped">{error}</p>}
    </form>
  );
}
