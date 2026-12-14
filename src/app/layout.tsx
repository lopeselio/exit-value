import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Geist, Geist_Mono, Overpass } from "next/font/google";
import { Logo } from "@/components/exit-sign";
import { MobileWallet } from "@/components/mobile-wallet";
import { THEME_SCRIPT, ThemeToggle } from "@/components/theme-toggle";
import "./globals.css";

const overpass = Overpass({ variable: "--font-overpass", subsets: ["latin"], weight: ["400", "600", "800", "900"] });
const geist = Geist({ variable: "--font-geist", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "https://exit-value-seven.vercel.app"),
  title: "Exit Value: what your Solana wallet is worth on the way out",
  description:
    "Wallets price long-tail tokens at the last trade. Exit Value shows what you'd actually get if you sold, who's ahead of you in the exit queue, and which pools are draining.",
};

export const viewport: Viewport = { themeColor: "#0b0d10", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${overpass.variable} ${geist.variable} ${geistMono.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col font-sans">
        <MobileWallet />
        <header className="sticky top-0 z-30 border-b border-line bg-bg/80 backdrop-blur-md">
          <nav className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3" aria-label="Main">
            <Link href="/" aria-label="Exit Value home">
              <Logo />
            </Link>
            <div className="flex items-center gap-0.5 overflow-x-auto text-sm font-medium text-muted">
              {[
                ["/#radar", "Trap radar"],
                ["/drains", "Live drains"],
                ["/replay", "Replay a rug"],
                ["/stocks", "Stocks"],
                ["/markets", "Drain markets"],
              ].map(([href, label]) => (
                <Link key={href} href={href} className="whitespace-nowrap rounded-full px-3 py-1.5 transition-colors hover:bg-panel-2 hover:text-ink">
                  {label}
                </Link>
              ))}
              <span className="mx-1 h-5 w-px bg-line" aria-hidden="true" />
              <ThemeToggle />
            </div>
          </nav>
        </header>
        <main className="flex-1">{children}</main>
        <footer className="border-t border-line bg-panel/60">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-5 text-sm text-muted">
            <span className="flex items-center gap-3">
              <Logo compact />
              <span>
                Data by{" "}
                <a className="font-bold text-cg-green underline-offset-2 hover:underline" href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">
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
