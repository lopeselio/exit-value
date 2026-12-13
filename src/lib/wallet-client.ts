"use client";

import { getWallets } from "@wallet-standard/app";
import type { Wallet, WalletAccount } from "@wallet-standard/base";
import { useEffect, useState } from "react";

type ConnectFeature = { connect: (input?: { silent?: boolean }) => Promise<{ accounts: readonly WalletAccount[] }> };
type SignTxFeature = {
  signTransaction: (
    ...inputs: { account: WalletAccount; transaction: Uint8Array; chain?: string }[]
  ) => Promise<readonly { signedTransaction: Uint8Array }[]>;
};

export const canSign = (w: Wallet) => "solana:signTransaction" in w.features;
const isSolana = (w: Wallet) => w.chains.some((c) => c.startsWith("solana:")) && "standard:connect" in w.features;

/** Solana wallets installed in this browser (Wallet Standard). */
export function useSolanaWallets(opts: { signing?: boolean } = {}) {
  const [wallets, setWallets] = useState<Wallet[]>([]);
  useEffect(() => {
    const api = getWallets();
    const refresh = () => setWallets(api.get().filter((w) => isSolana(w) && (!opts.signing || canSign(w))));
    refresh();
    const a = api.on("register", refresh);
    const b = api.on("unregister", refresh);
    return () => {
      a();
      b();
    };
  }, [opts.signing]);
  return wallets;
}

export async function connectWallet(w: Wallet): Promise<WalletAccount> {
  const { accounts } = await (w.features["standard:connect"] as ConnectFeature).connect();
  const account = accounts.find((a) => a.chains.some((c) => c.startsWith("solana:"))) ?? accounts[0];
  if (!account) throw new Error("No account returned");
  return account;
}

const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const toB64 = (b: Uint8Array) => btoa(Array.from(b, (x) => String.fromCharCode(x)).join(""));

/** Ask the wallet to sign a base64 transaction. Returns the signed transaction as base64. */
export async function signBase64(w: Wallet, account: WalletAccount, txBase64: string, chain = "solana:mainnet"): Promise<string> {
  const feature = w.features["solana:signTransaction"] as SignTxFeature | undefined;
  if (!feature) throw new Error(`${w.name} can't sign transactions here.`);
  const [out] = await feature.signTransaction({ account, transaction: fromB64(txBase64), chain });
  return toB64(out.signedTransaction);
}
