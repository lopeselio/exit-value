import Link from "next/link";
import { AddressForm } from "@/components/address-form";
import { ConnectWallet } from "@/components/connect-wallet";
import { Skip } from "@/components/skip";
import { short } from "@/lib/format";

const SAMPLES = [
  { address: "DA5HFp28o2FfgbQXAzyjutAHUwQmEzQFm6HVc39irhaL", note: "$238K on paper" },
  { address: "J2iegTG1JetVeYjpCmdeh2tTCMANB1ZDRiGCf24SmgHH", note: "$790K on paper" },
  { address: "FniZYxox48b6FPfJC9XZVAdVT3fQ6dUiXzQ5ZBjUCyz6", note: "memecoin trader" },
];

const FEATURES = [
  {
    title: "Exit value",
    body: "Every position re-priced at what a sale would actually return across its pools, after price impact and fees.",
    mood: "chill" as const,
  },
  {
    title: "Exit queue",
    body: "The bigger holders of your token share your exit. See what's left for you if they sell first.",
    mood: "nervous" as const,
  },
  {
    title: "Drain watch",
    body: "Liquidity pulled, sellers piling in, your share of the pool. Plus a live watch that pings you when a pool thins.",
    mood: "escaping" as const,
  },
];

export default function Home() {
  return (
    <div className="mx-auto max-w-5xl px-5">
      <section className="grid items-center gap-10 py-14 md:grid-cols-[1.4fr_1fr] md:py-20">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-lime">Real net worth for Solana wallets</p>
          <h1 className="font-display mt-4 text-5xl font-extrabold leading-[1.02] tracking-tight sm:text-6xl">
            Your wallet says one number.
            <br />
            <span className="text-sol">The pools say another.</span>
          </h1>
          <p className="mt-6 max-w-xl text-base leading-relaxed text-muted">
            Wallets price every long-tail token at its last trade. Selling into a thin pool pushes the price down as you
            go. Exit Value shows what you&apos;d actually walk away with, who&apos;s ahead of you in line, and which pools
            are draining.
          </p>
        </div>
        <div className="flex justify-center md:justify-end">
          <Skip mood="chill" size={300} />
        </div>
      </section>

      <section className="border-sol rounded-xl p-5 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="flex-1">
            <AddressForm />
          </div>
          <ConnectWallet />
        </div>
        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted">
          <span>Try a real wallet:</span>
          {SAMPLES.map((s) => (
            <Link key={s.address} href={`/wallet/${s.address}`} className="hover:text-ink">
              <span className="num underline underline-offset-2">{short(s.address)}</span> <span>· {s.note}</span>
            </Link>
          ))}
        </div>
        <p className="mt-3 text-xs text-muted">Read-only. Connecting only shares your public address; nothing is signed.</p>
      </section>

      <section className="grid gap-4 py-16 md:grid-cols-3">
        {FEATURES.map((f) => (
          <div key={f.title} className="rounded-xl border border-line bg-panel p-5">
            <Skip mood={f.mood} size={110} />
            <h2 className="font-display mt-3 text-lg font-extrabold">{f.title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">{f.body}</p>
          </div>
        ))}
      </section>

      <section className="mb-20 grid gap-6 rounded-xl border border-line bg-panel p-6 md:grid-cols-[auto_1fr] md:items-center">
        <Skip mood="escaping" size={150} />
        <div>
          <h2 className="font-display text-xl font-extrabold">Meet Skip.</h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
            Skinks survive predators by dropping their tail and running. Skip knows every long tail needs an exit plan.
            Skip&apos;s mood follows your wallet: relaxed when your exits are wide open, sweating when they narrow, and
            gone (tail left behind) when you&apos;re trapped.
          </p>
        </div>
      </section>
    </div>
  );
}
