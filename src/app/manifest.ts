import type { MetadataRoute } from "next";

/** Installable web app: what Android (and the Seeker's Trusted Web Activity wrapper) reads to launch Exit Value. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Exit Value",
    short_name: "Exit Value",
    description: "What your Solana wallet is really worth on the way out, and the safest way to get out.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0b0d10",
    theme_color: "#0b0d10",
    categories: ["finance", "utilities"],
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
