import Link from "next/link";
import { AddressForm } from "@/components/address-form";
import { short } from "@/lib/format";

const SAMPLES = [
  { address: "DA5HFp28o2FfgbQXAzyjutAHUwQmEzQFm6HVc39irhaL", note: "concentrated long-tail bag" },
  { address: "J2iegTG1JetVeYjpCmdeh2tTCMANB1ZDRiGCf24SmgHH", note: "$790K on paper" },
  { address: "FniZYxox48b6FPfJC9XZVAdVT3fQ6dUiXzQ5ZBjUCyz6", note: "memecoin trader" },
];

export default function Home() {
  return (
    <div className="mx-auto max-w-5xl px-5 py-16 sm:py-24">
      <p className="text-xs uppercase tracking-[0.2em] text-muted">Real net worth for Solana wallets</p>
      <h1 className="mt-4 max-w-3xl text-4xl font-semibold leading-[1.1] tracking-tight sm:text-5xl">
        Your wallet says one number.
        <br />
        <span className="text-muted">The pools say another.</span>
      </h1>
      <p className="mt-6 max-w-2xl text-base leading-relaxed text-muted">
        Wallets value every token at its last trade. For long-tail tokens with thin pools, selling moves the price
        against you. Exit Value estimates what each position would actually return after slippage, and flags the
        bags you can&apos;t get out of.
      </p>

      <div className="mt-10 max-w-2xl">
        <AddressForm />
        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted">
          <span>Try:</span>
          {SAMPLES.map((s) => (
            <Link key={s.address} href={`/wallet/${s.address}`} className="hover:text-ink">
              <span className="num underline">{short(s.address)}</span> <span>· {s.note}</span>
            </Link>
          ))}
        </div>
      </div>

      <dl className="mt-20 grid gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-3">
        {[
          ["Displayed value", "Balance × last trade price. What every wallet app shows."],
          ["Exit value", "What a sell would return across the token's pools after price impact and fees."],
          ["Trapped", "Positions that lose more than half their value on the way out."],
        ].map(([t, d]) => (
          <div key={t} className="bg-bg p-5">
            <dt className="text-sm font-medium">{t}</dt>
            <dd className="mt-2 text-sm leading-relaxed text-muted">{d}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
