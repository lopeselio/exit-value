window.TIMELINE = {
 "dur": 137.324,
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
     "frames": 358,
     "start": 0
    }
   ],
   "vo": "Your wallet prices every token at its last trade. Sell a big bag into a thin pool and the price slides under you. Let's follow one real wallet all the way out.",
   "voT0": 0.6,
   "voT1": 13.4,
   "t0": 0,
   "t1": 13.7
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
     "frames": 359,
     "start": 372
    }
   ],
   "vo": "Connect, and the whole wallet gets priced on the way out. $12.5M on paper. Sold today, it walks away with $6.96M. 44% disappears.",
   "voT0": 14.0,
   "voT1": 24.87878787878788,
   "t0": 13.7,
   "t1": 25.179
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
     "frames": 403,
     "start": 0
    }
   ],
   "vo": "Every big position gets a real Jupiter sell quote. Its $1.11M of WIF only fetches $658K if it sells all at once.",
   "voT0": 25.478787878787877,
   "voT1": 37.69090909090909,
   "t0": 25.179,
   "t1": 37.991
  },
  {
   "id": "queue",
   "title": "Exit queue",
   "hot": [
    "queue"
   ],
   "subs": [
    "Bigger holders share your exit",
    "What's left if they sell first",
    "From CoinGecko top holders"
   ],
   "items": [
    {
     "clip": "queue",
     "f": 0,
     "tr": "push",
     "to": 0.69,
     "frames": 292,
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
     "frames": 132,
     "start": 292
    }
   ],
   "vo": "And it isn't alone at the door. Ten bigger WIF holders with $39.7M sit ahead of it. So we plan the way out.",
   "voT0": 38.29090909090909,
   "voT1": 51.13939393939394,
   "t0": 37.991,
   "t1": 51.439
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
    "Safety checks read from the mint on Solana"
   ],
   "items": [
    {
     "clip": "token",
     "f": 0,
     "tr": "none",
     "frames": 408,
     "start": 0
    }
   ],
   "vo": "The WIF report grades the exit and ladders live quotes. $100 sells clean. $1M loses 38%.",
   "voT0": 51.739393939393935,
   "voT1": 64.1030303030303,
   "t0": 51.439,
   "t1": 64.403
  },
  {
   "id": "plan",
   "title": "Run my\nexit plan",
   "hot": [
    "exit"
   ],
   "subs": [
    "Chunks under 2% price impact",
    "Paced to a fifth of daily buy volume",
    "A Jupiter recurring order you sign yourself"
   ],
   "logos": [
    [
     "jupiter.png",
     "Jupiter"
    ],
    [
     "solana.svg",
     "Solana"
    ]
   ],
   "items": [
    {
     "clip": "plan",
     "f": 0,
     "tr": "push",
     "frames": 452,
     "start": 0
    }
   ],
   "vo": "So the plan sells in chunks under 2% impact, paced to the buyers who show up each day. One click builds the Jupiter recurring order: 33 sells of $33.7K, signed in your own wallet.",
   "voT0": 64.70303030303029,
   "voT1": 78.39999999999998,
   "t0": 64.403,
   "t1": 78.7
  },
  {
   "id": "blink",
   "title": "Exit grade\nBlink",
   "hot": [
    "Blink"
   ],
   "subs": [
    "Every report is a Solana Action",
    "Share the grade on X",
    "Sell the safe chunk from the post"
   ],
   "items": [
    {
     "clip": "blink",
     "f": 0,
     "tr": "push",
     "frames": 535,
     "start": 0
    }
   ],
   "vo": "The same report is a Solana Blink. Share it, and anyone can sell a safe chunk straight from the post.",
   "voT0": 78.99999999999999,
   "voT1": 95.21212121212119,
   "t0": 78.7,
   "t1": 95.512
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
     "frames": 617,
     "start": 0
    }
   ],
   "vo": "Then WIF's exit price goes on chain, to our Anchor program. Lenders can value collateral at what a liquidation would actually fetch, not the last trade.",
   "voT0": 95.8121212121212,
   "voT1": 114.5090909090909,
   "t0": 95.512,
   "t1": 114.809
  },
  {
   "id": "markets",
   "title": "Drain\nmarkets",
   "hot": [
    "Drain"
   ],
   "subs": [
    "Will WIF's main pool lose a quarter of its liquidity?",
    "Bets and payouts on chain",
    "Settled from CoinGecko pool data"
   ],
   "logos": [
    [
     "solana.svg",
     "Solana devnet"
    ]
   ],
   "items": [
    {
     "clip": "markets",
     "f": 0,
     "tr": "push",
     "frames": 512,
     "start": 0
    }
   ],
   "vo": "Last, bet on the pool itself. Will WIF's main pool lose a quarter of its liquidity by tomorrow? The bet lands on chain and settles from CoinGecko pool data.",
   "voT0": 115.1090909090909,
   "voT1": 130.6242424242424,
   "t0": 114.809,
   "t1": 130.924
  },
  {
   "id": "end",
   "end": true,
   "title": "",
   "hot": [],
   "subs": [],
   "items": [],
   "vo": "Exit Value. Know your exit before you need it.",
   "tail": 2.5,
   "voT0": 131.22424242424242,
   "voT1": 134.8242424242424,
   "t0": 130.924,
   "t1": 137.324
  }
 ]
};
