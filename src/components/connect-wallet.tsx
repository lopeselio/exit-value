"use client";

import { getWallets } from "@wallet-standard/app";
import type { Wallet } from "@wallet-standard/base";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

type ConnectFeature = { "standard:connect": { connect: (input?: { silent?: boolean }) => Promise<{ accounts: readonly { address: string }[] }> } };

const isSolanaWallet = (w: Wallet) =>
  w.chains.some((c) => c.startsWith("solana:")) && "standard:connect" in w.features;

/** Read-only connect: we only take the public address to look the wallet up. Nothing is signed. */
export function ConnectWallet() {
  const router = useRouter();
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const api = getWallets();
    const refresh = () => setWallets(api.get().filter(isSolanaWallet));
    refresh();
    const offRegister = api.on("register", refresh);
    const offUnregister = api.on("unregister", refresh);
    return () => {
      offRegister();
      offUnregister();
    };
  }, []);

  useEffect(() => {
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  async function connect(w: Wallet) {
    setBusy(w.name);
    setError(null);
    try {
      const { accounts } = await (w.features as unknown as ConnectFeature)["standard:connect"].connect();
      const address = accounts[0]?.address;
      if (!address) throw new Error("No account returned");
      setOpen(false);
      router.push(`/wallet/${address}`);
    } catch {
      setError(`Couldn't connect to ${w.name}.`);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => (wallets.length === 1 ? connect(wallets[0]) : setOpen((o) => !o))}
        className="h-12 whitespace-nowrap rounded-lg border border-edge bg-exit px-4 text-[15px] font-extrabold text-on-exit hover:bg-exit-deep"
      >
        {busy ? `Connecting ${busy}…` : wallets.length === 1 ? `Connect ${wallets[0].name}` : "Connect wallet"}
      </button>
      {open && (
        <div className="absolute right-0 z-20 mt-2 w-64 rounded-lg border border-edge bg-panel p-2 shadow-xl">
          {wallets.length === 0 ? (
            <p className="p-2 text-xs leading-relaxed text-muted">
              No Solana wallet found in this browser. Install{" "}
              <a className="text-ink underline" href="https://phantom.com" target="_blank" rel="noreferrer">Phantom</a>,{" "}
              <a className="text-ink underline" href="https://solflare.com" target="_blank" rel="noreferrer">Solflare</a> or{" "}
              <a className="text-ink underline" href="https://backpack.app" target="_blank" rel="noreferrer">Backpack</a>, or paste an
              address instead.
            </p>
          ) : (
            wallets.map((w) => (
              <button
                key={w.name}
                type="button"
                onClick={() => connect(w)}
                className="flex w-full items-center gap-3 rounded-md p-2 text-left text-sm hover:bg-panel-2"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={w.icon} alt="" width={20} height={20} className="rounded" />
                {w.name}
              </button>
            ))
          )}
        </div>
      )}
      {error && <p className="absolute right-0 mt-2 text-xs text-trapped">{error}</p>}
    </div>
  );
}
