import type { Metadata } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Exit Value: what your Solana wallet is really worth",
  description:
    "Wallets price long-tail tokens at the last trade. Exit Value shows what you'd actually get if you sold, after slippage.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col font-sans">
        <header className="border-b border-line">
          <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4">
            <Link href="/" className="text-sm font-semibold tracking-tight">
              Exit Value
            </Link>
            <span className="text-xs text-muted">Solana · long-tail liquidity</span>
          </div>
        </header>
        <main className="flex-1">{children}</main>
        <footer className="border-t border-line">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-5 py-4 text-xs text-muted">
            <span>
              Data by{" "}
              <a className="underline hover:text-ink" href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">
                CoinGecko API
              </a>
            </span>
            <span>Estimates from pool reserves. Not a quote, not financial advice.</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
