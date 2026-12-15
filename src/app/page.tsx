import Link from "next/link";
import { scanDrains } from "@/lib/drains";
import { Suspense } from "react";
import { AddressForm } from "@/components/address-form";
import { ConnectWallet } from "@/components/connect-wallet";
import { DrainAlerts } from "@/components/drain-alerts";
import { ExitSign } from "@/components/exit-sign";
import { Skip } from "@/components/skip";
import { TrapRadar } from "@/components/trap-radar";
import { short } from "@/lib/format";

const SAMPLES = [
  { address: "J2iegTG1JetVeYjpCmdeh2tTCMANB1ZDRiGCf24SmgHH", note: "about $800K on paper" },
  { address: "DA5HFp28o2FfgbQXAzyjutAHUwQmEzQFm6HVc39irhaL", note: "one big long-tail bag" },
  { address: "FniZYxox48b6FPfJC9XZVAdVT3fQ6dUiXzQ5ZBjUCyz6", note: "memecoin trader" },
];

const QUESTIONS = [
  {
    mood: "chill" as const,
    q: "What would I actually get?",
    a: "Your biggest positions are priced with live Jupiter sell quotes for the whole balance. The rest are estimated from their CoinGecko pool liquidity.",
  },
  {
    mood: "nervous" as const,
    q: "Who gets out before me?",
    a: "The bigger holders of your token use the same exit. The exit queue shows what's left for you if they sell first.",
  },
  {
    mood: "escaping" as const,
    q: "Is the exit closing?",
    a: "Drain watch flags pulled liquidity, sellers piling in and unlocked pools, and pings you while you watch.",
  },
];

export default function Home() {
  return (
    <>
      <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 pb-16 pt-14 lg:grid-cols-[1.05fr_1fr] lg:pt-20">
        <div>
          <h1 className="text-[40px] font-semibold leading-[1.05] tracking-[-0.035em] sm:text-[56px]">
            What&apos;s your wallet worth on the way out?
          </h1>
          <p className="mt-5 max-w-[34rem] text-[17px] leading-relaxed text-muted">
            Wallets price every token at its last trade. Sell a long-tail bag into a thin pool and the price slides
            under you. Exit Value shows what you&apos;d really walk away with.
          </p>
          <div className="mt-8 max-w-[34rem]">
            <AddressForm />
            <div className="mt-3 flex items-center gap-3 text-sm text-muted">
              <span>or check your own wallet</span>
              <ConnectWallet />
            </div>
          </div>
          <p className="mt-4 text-sm text-muted">
            Or try a real wallet:{" "}
            {SAMPLES.map((s, i) => (
              <span key={s.address}>
                <Link href={`/wallet/${s.address}`} className="num font-medium text-ink underline decoration-exit/60 underline-offset-4 hover:text-exit">
                  {short(s.address)}
                </Link>{" "}
                ({s.note}){i < SAMPLES.length - 1 ? ", " : "."}
              </span>
            ))}
          </p>
          <p className="mt-2 text-sm text-muted">Read-only. Connecting shares your public address and never asks you to sign.</p>
        </div>
        <div className="flex flex-col items-center gap-6 lg:items-end">
          <div className="relative">
            <ExitSign />
            <Suspense fallback={null}>
              <HeroChips />
            </Suspense>
          </div>
          <div className="flex items-end gap-3 lg:mr-8">
            <p className="mb-6 max-w-[14rem] rounded-2xl border border-edge bg-panel px-3.5 py-2.5 text-sm text-muted-strong">
              Skinks drop their tail to escape. Know your exit before you need it.
            </p>
            <Skip mood="escaping" size={190} />
          </div>
          <DrainAlerts />
        </div>
      </section>

      <section id="radar" className="border-y border-line bg-panel/50">
        <div className="mx-auto max-w-6xl px-5 py-14">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="section-title font-display">Trap radar</h2>
              <p className="mt-2 max-w-2xl text-muted">
                Trending Solana tokens, ranked by how little of their market cap their pools can actually pay out.
                Updated hourly.
              </p>
            </div>
            <Skip mood="nervous" size={120} />
          </div>
          <div className="mt-6">
            <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-panel-2" />}>
              <TrapRadar />
            </Suspense>
          </div>
          <p className="mt-3 text-sm text-muted">Click a token for its exit ladder, safety checks and the holders waiting to sell.</p>
        </div>
      </section>

      <section id="how" className="mx-auto max-w-6xl px-5 py-16">
        <h2 className="section-title font-display">Three questions your wallet app won&apos;t answer</h2>
        <div className="mt-8 grid gap-10 md:grid-cols-3">
          {QUESTIONS.map((x) => (
            <div key={x.q}>
              <Skip mood={x.mood} size={130} />
              <h3 className="font-display mt-3 text-xl font-extrabold">{x.q}</h3>
              <p className="mt-2 leading-relaxed text-muted">{x.a}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto mb-20 max-w-6xl px-5">
        <div className="overflow-hidden rounded-xl border border-edge bg-panel">
          <div className="caution-tape h-3" />
          <div className="grid gap-6 p-6 md:grid-cols-[auto_1fr] md:items-center">
            <Skip mood="chill" size={170} />
            <div>
              <h2 className="section-title font-display">Meet Skip</h2>
              <p className="mt-2 max-w-2xl leading-relaxed text-muted">
                Skinks survive predators by dropping their tail and running. Skip lives in the long tail of Solana and
                always knows where the exit is. Skip&apos;s mood follows your wallet: relaxed when the exits are wide open,
                sweating when they narrow, and gone, tail left behind, when you&apos;re trapped.
              </p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

/** Live figures floating around the sign: what's draining right now and the latest replayed rug. */
async function HeroChips() {
  const s = await scanDrains().catch(() => null);
  const draining = s?.drains.filter((d) => d.status === "draining") ?? [];
  const top = draining[0];
  const chip = "num absolute hidden items-center gap-2 whitespace-nowrap rounded-full border border-edge bg-panel/95 px-3 py-1.5 text-xs shadow-xl backdrop-blur sm:inline-flex";
  return (
    <>
      {draining.length > 0 && (
        <Link href="/drains" className={`${chip} -left-6 -top-4 hover:border-exit`}>
          <span className="size-1.5 rounded-full bg-thin" />
          {draining.length} pools draining now
        </Link>
      )}
      {top && (
        <Link href={`/replay?pool=${top.pool}`} className={`${chip} -bottom-4 right-6 hover:border-exit`}>
          <span className="font-sans font-medium">{top.name}</span>
          <span className="text-trapped">−{Math.round(Math.min(top.pulledPct, 1) * 100)}% liquidity</span>
        </Link>
      )}
    </>
  );
}

