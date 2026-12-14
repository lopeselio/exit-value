import type { Metadata } from "next";
import Link from "next/link";
import { Overpass } from "next/font/google";
import { Logo } from "@/components/exit-sign";
import "./globals.css";

const overpass = Overpass({ variable: "--font-overpass", subsets: ["latin"], weight: ["400", "600", "800", "900"] });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "https://exit-value-seven.vercel.app"),
  title: "Exit Value: what your Solana wallet is worth on the way out",
  description:
    "Wallets price long-tail tokens at the last trade. Exit Value shows what you'd actually get if you sold, who's ahead of you in the exit queue, and which pools are draining.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${overpass.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col font-sans">
        <header className="border-b border-line bg-panel">
          <nav className="mx-auto flex max-w-6xl items-center justify-between px-5 py-3" aria-label="Main">
            <Link href="/" aria-label="Exit Value home">
              <Logo />
            </Link>
            <div className="flex items-center gap-5 text-sm font-semibold">
              <Link href="/#radar" className="hover:text-exit-deep">Trap radar</Link>
              <Link href="/stocks" className="hover:text-exit-deep">Stocks</Link>
              <Link href="/drains" className="hover:text-exit-deep">Live drains</Link>
              <Link href="/replay" className="hover:text-exit-deep">Replay a rug</Link>
              <Link href="/markets" className="hover:text-exit-deep">Drain markets</Link>
              <Link href="/#how" className="hidden hover:text-exit-deep sm:inline">How it works</Link>
            </div>
          </nav>
        </header>
        <main className="flex-1">{children}</main>
        <footer className="border-t border-line bg-panel">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-5 text-sm text-muted">
            <span className="flex items-center gap-3">
              <Logo compact />
              <span>
                Data by{" "}
                <a className="font-semibold text-exit-deep underline-offset-2 hover:underline" href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">
                  CoinGecko API
                </a>
                . Sell routes by Jupiter. Built on Solana for the Long Tail hackathon.
              </span>
            </span>
            <span>Estimates and live quotes, not trade offers. Not financial advice.</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
