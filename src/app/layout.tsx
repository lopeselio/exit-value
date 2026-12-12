import type { Metadata } from "next";
import Link from "next/link";
import { Bricolage_Grotesque, Geist, Geist_Mono } from "next/font/google";
import { Skip } from "@/components/skip";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
const display = Bricolage_Grotesque({ variable: "--font-display", subsets: ["latin"], weight: ["600", "800"] });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "https://exit-value-seven.vercel.app"),
  title: "Exit Value: what your Solana wallet is really worth",
  description:
    "Wallets price long-tail tokens at the last trade. Exit Value shows what you'd actually get if you sold, who's ahead of you in the exit queue, and which pools are draining.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} ${display.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col font-sans">
        <header className="border-b border-line/70 backdrop-blur">
          <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-3">
            <Link href="/" className="flex items-center gap-2">
              <Skip size={44} />
              <span className="font-display text-lg font-extrabold tracking-tight">
                Exit <span className="text-sol">Value</span>
              </span>
            </Link>
            <span className="hidden text-xs text-muted sm:block">Know your exit before you need it</span>
          </div>
        </header>
        <main className="flex-1">{children}</main>
        <footer className="border-t border-line/70">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-5 py-4 text-xs text-muted">
            <span>
              Data by{" "}
              <a className="text-lime underline-offset-2 hover:underline" href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">
                CoinGecko API
              </a>{" "}
              · sell routes by Jupiter · built on Solana for the Long Tail hackathon
            </span>
            <span>Estimates, not quotes. Not financial advice.</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
