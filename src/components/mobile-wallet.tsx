"use client";

import { useEffect } from "react";
import {
  createDefaultAuthorizationCache,
  createDefaultChainSelector,
  createDefaultWalletNotFoundHandler,
  registerMwa,
} from "@solana-mobile/wallet-standard-mobile";

/**
 * On Android (Seeker and other Solana phones), register Mobile Wallet Adapter as a Wallet Standard wallet, so the
 * phone's wallet app shows up in every "Sign with" list next to browser extensions. Does nothing on desktop.
 */
export function MobileWallet() {
  useEffect(() => {
    if (!/android/i.test(navigator.userAgent)) return;
    registerMwa({
      appIdentity: { name: "Exit Value", uri: window.location.origin, icon: "/icon-192.png" },
      authorizationCache: createDefaultAuthorizationCache(),
      chains: ["solana:mainnet", "solana:devnet"],
      chainSelector: createDefaultChainSelector(),
      onWalletNotFound: createDefaultWalletNotFoundHandler(),
    });
  }, []);
  return null;
}
