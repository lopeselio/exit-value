window.TIMELINE = {
 "dur": 145.235,
 "shots": [
  {
   "id": "intro",
   "title": "Exit\nValue",
   "hot": [
    "Value"
   ],
   "subs": [
    "Real net worth for Solana wallets",
    "What you'd get if you actually sold",
    "Data by CoinGecko API"
   ],
   "items": [
    {
     "clip": "connect",
     "f": 0,
     "tr": "fade",
     "to": 0.49,
     "frames": 364,
     "start": 0
    }
   ],
   "vo": "Let's follow one real Solana wallet all the way out.",
   "code": [
    "Next.js app, Anchor program, MCP server"
   ],
   "voT0": 0.6,
   "voT1": 8.183333333333334,
   "t0": 0,
   "t1": 8.483
  },
  {
   "id": "connected",
   "title": "Paper vs.\nexit value",
   "hot": [
    "exit"
   ],
   "subs": [
    "Connect a wallet, or paste any address",
    "Read-only: nothing to sign",
    "Holdings priced with CoinGecko"
   ],
   "items": [
    {
     "clip": "connect",
     "f": 0,
     "tr": "none",
     "from": 0.51,
     "url": [
      "exit-value-seven.vercel.app",
      "/wallet/5z7g\u20267efg2"
     ],
     "frames": 365,
     "start": 378
    }
   ],
   "vo": "Connect, and the wallet is priced on the way out: $11.4M on paper, $6.25M if sold today.",
   "code": [
    "src/components/connect-wallet.tsx",
    "src/lib/report.ts"
   ],
   "voT0": 8.783333333333333,
   "voT1": 18.57333333333333,
   "t0": 8.483,
   "t1": 18.873
  },
  {
   "id": "reality",
   "title": "Reality\ncheck",
   "hot": [
    "Reality"
   ],
   "subs": [
    "Biggest positions get a live Jupiter sell quote",
    "The model column uses CoinGecko pool reserves",
    "No route means no way out at all"
   ],
   "logos": [
    [
     "jupiter.png",
     "Jupiter"
    ]
   ],
   "items": [
    {
     "clip": "wallet",
     "f": 0,
     "tr": "push",
     "frames": 390,
     "start": 0
    }
   ],
   "vo": "Big positions get a real Jupiter sell quote. Its $1.01M of WIF only fetches $602K.",
   "code": [
    "src/lib/exit.ts",
    "src/lib/jupiter.ts"
   ],
   "voT0": 19.173333333333332,
   "voT1": 29.60333333333333,
   "t0": 18.873,
   "t1": 29.903
  },
  {
   "id": "queue",
   "title": "Exit queue",
   "hot": [
    "queue"
   ],
   "subs": [
    "Top holders from CoinGecko, ranked ahead of you",
    "Alerts when one of them starts selling",
    "Holders ahead drain the pool first"
   ],
   "items": [
    {
     "clip": "queue",
     "f": 0,
     "tr": "push",
     "to": 0.69,
     "frames": 289,
     "start": 0
    },
    {
     "clip": "queue",
     "f": 0.69,
     "tr": "none",
     "from": 0.69,
     "url": [
      "exit-value-seven.vercel.app",
      "/token/EKpQ\u2026zcjm?sell=1112061"
     ],
     "frames": 130,
     "start": 289
    }
   ],
   "vo": "And it isn't alone at the door. Ten bigger WIF holders with $36.5M sit ahead of it. So we plan the way out.",
   "code": [
    "src/lib/exit.ts",
    "src/lib/insights.ts"
   ],
   "voT0": 30.203333333333333,
   "voT1": 40.63333333333333,
   "t0": 29.903,
   "t1": 40.933
  },
  {
   "id": "rescue",
   "title": "Rescue\nplan",
   "hot": [
    "Rescue"
   ],
   "subs": [
    "Every stuck position in one place",
    "Sell now vs. leave in clean chunks",
    "What patience actually recovers"
   ],
   "items": [
    {
     "clip": "rescue",
     "f": 0,
     "tr": "push",
     "from": 0.12,
     "to": 0.8,
     "frames": 423,
     "start": 74
    }
   ],
   "vo": "The rescue plan puts every stuck position side by side: dump it now, or leave in chunks the pools can absorb.",
   "code": [
    "src/lib/rescue.ts"
   ],
   "voT0": 41.233333333333334,
   "voT1": 50.045833333333334,
   "t0": 40.933,
   "t1": 50.346
  },
  {
   "id": "loans",
   "title": "Loans at\nexit value",
   "hot": [
    "exit"
   ],
   "subs": [
    "Kamino and Jupiter Lend loans",
    "Collateral priced at what it really sells for",
    "Liquidation risk at exit value"
   ],
   "items": [
    {
     "clip": "loans",
     "f": 0,
     "tr": "push",
     "from": 0.06,
     "to": 0.4,
     "frames": 274,
     "start": 48
    },
    {
     "clip": "loans",
     "f": 0.62,
     "tr": "fade",
     "from": 0.53,
     "to": 0.78,
     "frames": 201,
     "start": 426
    }
   ],
   "vo": "Loans get the same test. This Kamino loan looks safe at 36% loan-to-value. Price the Bonk at what it really sells for: 58%, past the liquidation line.",
   "code": [
    "src/lib/kamino.ts",
    "src/lib/jupiter-lend.ts"
   ],
   "voT0": 50.645833333333336,
   "voT1": 62.755833333333335,
   "t0": 50.346,
   "t1": 63.056
  },
  {
   "id": "lp",
   "title": "LP at\nexit value",
   "hot": [
    "LP"
   ],
   "subs": [
    "Meteora DLMM and DAMM v2, Orca Whirlpools",
    "Withdraw both sides, then sell them",
    "Out-of-range and locked liquidity flagged"
   ],
   "items": [
    {
     "clip": "lp",
     "f": 0,
     "tr": "push",
     "from": 0.06,
     "to": 0.4,
     "frames": 249,
     "start": 43
    },
    {
     "clip": "lp",
     "f": 0.62,
     "tr": "fade",
     "from": 0.55,
     "to": 0.76,
     "frames": 153,
     "start": 402
    }
   ],
   "vo": "Same for liquidity on Meteora and Orca. This PAIN position shows $415K. Pull it out, and the PAIN has no route at all.",
   "code": [
    "src/lib/meteora.ts",
    "src/lib/orca.ts"
   ],
   "voT0": 63.35583333333334,
   "voT1": 74.02583333333334,
   "t0": 63.056,
   "t1": 74.326
  },
  {
   "id": "token",
   "title": "Can I\nsell?",
   "hot": [
    "sell?"
   ],
   "subs": [
    "An exit grade for every token",
    "Live Jupiter quotes from $100 to $1M",
    "Every report is also a Solana Blink"
   ],
   "items": [
    {
     "clip": "token",
     "f": 0,
     "tr": "none",
     "frames": 403,
     "start": 0
    }
   ],
   "vo": "The WIF report grades the exit and ladders live quotes. $100 sells clean. $1M loses 40%.",
   "code": [
    "src/lib/token.ts"
   ],
   "voT0": 74.62583333333333,
   "voT1": 84.89583333333333,
   "t0": 74.326,
   "t1": 85.196
  },
  {
   "id": "stockexit",
   "title": "Exit into\nstocks",
   "hot": [
    "stocks"
   ],
   "subs": [
    "Swap each chunk straight into SPYx or NVDAx",
    "Checks the way out and the way back",
    "Preview it on mainnet before you sign"
   ],
   "items": [
    {
     "clip": "stockexit",
     "f": 0,
     "tr": "push",
     "from": 0,
     "to": 0.72,
     "rate": 2.0,
     "frames": 581,
     "start": 0
    }
   ],
   "vo": "Or exit straight into a tokenized stock. One Jupiter swap from WIF into SPYx, checked both ways, and previewed on mainnet before you sign.",
   "logos": [
    [
     "jupiter.png",
     "Jupiter"
    ]
   ],
   "code": [
    "src/lib/stocks.ts",
    "src/app/api/exit-order/simulate"
   ],
   "voT0": 85.49583333333334,
   "voT1": 96.16583333333334,
   "t0": 85.196,
   "t1": 96.466
  },
  {
   "id": "replay",
   "title": "Replay\na rug",
   "hot": [
    "rug"
   ],
   "subs": [
    "A real pool, drained in steps",
    "When Drain watch would have warned you",
    "How long holders had to get out"
   ],
   "items": [
    {
     "clip": "replay",
     "f": 0,
     "tr": "push",
     "from": 0.06,
     "to": 1,
     "rate": 2.0,
     "frames": 709,
     "start": 45
    }
   ],
   "vo": "And here's why it matters. Replay a real rug from CoinGecko data: the first pull fires the warning, hours before the pool is empty.",
   "code": [
    "src/lib/replay.ts"
   ],
   "voT0": 96.76583333333333,
   "voT1": 108.5825,
   "t0": 96.466,
   "t1": 108.883
  },
  {
   "id": "oracle",
   "title": "Exit price\noracle",
   "hot": [
    "oracle"
   ],
   "subs": [
    "Loss at every sale size, stored on Solana",
    "Anchor program other programs can read",
    "Lend at what a liquidation would fetch"
   ],
   "logos": [
    [
     "solana.svg",
     "Solana devnet"
    ],
    [
     "rust.svg",
     "Anchor"
    ]
   ],
   "items": [
    {
     "clip": "oracle",
     "f": 0,
     "tr": "push",
     "from": 0,
     "to": 0.78,
     "frames": 471,
     "start": 0
    }
   ],
   "vo": "Then WIF's exit price goes on chain to our Anchor program, so lenders can value collateral at what a liquidation would really fetch.",
   "code": [
    "onchain/programs/exit_value"
   ],
   "voT0": 109.1825,
   "voT1": 118.995,
   "t0": 108.883,
   "t1": 119.295
  },
  {
   "id": "agent",
   "title": "For AI\nagents",
   "hot": [
    "agents"
   ],
   "subs": [
    "MCP server with 8 tools",
    "A real session against the live server",
    "Agents plan and preview; they never sign"
   ],
   "items": [
    {
     "clip": "agent",
     "f": 0,
     "tr": "push",
     "from": 0,
     "to": 0.97,
     "rate": 2.0,
     "frames": 595,
     "start": 0
    }
   ],
   "vo": "Agents get all of it over MCP. A real Claude session finds this Jupiter Lend loan at 126% loan-to-value at exit value, and says: repay first.",
   "code": [
    "src/app/api/mcp/route.ts"
   ],
   "voT0": 119.595,
   "voT1": 132.265,
   "t0": 119.295,
   "t1": 132.565
  },
  {
   "id": "end",
   "end": true,
   "title": "",
   "hot": [],
   "subs": [],
   "items": [],
   "vo": "Trap radar, back-door checks, live alerts and drain markets are in part two. Exit Value. Know your exit before you need it.",
   "tail": 2.5,
   "note": "Part 2 in the thread: alerts, traps and drain markets",
   "voT0": 132.865,
   "voT1": 142.735,
   "t0": 132.565,
   "t1": 145.235
  }
 ]
};
