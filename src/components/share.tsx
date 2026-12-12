"use client";

import { useState } from "react";

export function Share({ wallet, text }: { wallet: string; text: string }) {
  const [copied, setCopied] = useState(false);
  const pageUrl = () => `${window.location.origin}/wallet/${wallet}`;
  return (
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        onClick={() =>
          window.open(
            `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(pageUrl())}`,
            "_blank",
            "noopener,noreferrer",
          )
        }
        className="inline-flex h-9 items-center rounded-md bg-ink px-3 text-xs font-semibold text-bg hover:opacity-90"
      >
        Share on X
      </button>
      <button
        type="button"
        onClick={async () => {
          await navigator.clipboard.writeText(pageUrl());
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
        className="h-9 rounded-md border border-line px-3 text-xs font-semibold hover:bg-panel-2"
      >
        {copied ? "Copied" : "Copy link"}
      </button>
    </div>
  );
}
