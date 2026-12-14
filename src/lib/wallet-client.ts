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

type SignAndSendFeature = {
  signAndSendTransaction: (
    ...inputs: { account: WalletAccount; transaction: Uint8Array; chain: string }[]
  ) => Promise<readonly { signature: Uint8Array }[]>;
};

/** Phone wallets reached through Mobile Wallet Adapter may only offer sign-and-send, so either counts. */
export const canSign = (w: Wallet) => "solana:signTransaction" in w.features || "solana:signAndSendTransaction" in w.features;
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

const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
function base58(bytes: Uint8Array): string {
  const digits = [0];
  for (const byte of bytes) {
    let carry = byte;
    for (let i = 0; i < digits.length; i++) {
      carry += digits[i] << 8;
      digits[i] = carry % 58;
      carry = (carry / 58) | 0;
    }
    while (carry) {
      digits.push(carry % 58);
      carry = (carry / 58) | 0;
    }
  }
  let out = "";
  for (const byte of bytes) {
    if (byte !== 0) break;
    out += "1";
  }
  for (let i = digits.length - 1; i >= 0; i--) out += B58[digits[i]];
  return out;
}

/**
 * Sign a base64 transaction if the wallet can sign without sending (then the app sends it, or hands it to Jupiter).
 * Otherwise let the wallet sign and send it itself, which is all some Mobile Wallet Adapter wallets offer.
 */
export async function signOrSend(
  w: Wallet,
  account: WalletAccount,
  txBase64: string,
  chain = "solana:mainnet",
): Promise<{ signed: string } | { signature: string }> {
  if ("solana:signTransaction" in w.features) return { signed: await signBase64(w, account, txBase64, chain) };
  const feature = w.features["solana:signAndSendTransaction"] as SignAndSendFeature | undefined;
  if (!feature) throw new Error(`${w.name} can't sign transactions here.`);
  const [out] = await feature.signAndSendTransaction({ account, transaction: fromB64(txBase64), chain });
  return { signature: base58(out.signature) };
}
