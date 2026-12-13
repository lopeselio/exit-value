import { explorer, sendSigned } from "@/lib/onchain/program";

/** Submit a wallet-signed devnet transaction (bet or claim). */
export async function POST(req: Request) {
  const { signedTransaction } = (await req.json().catch(() => ({}))) as { signedTransaction?: string };
  if (!signedTransaction) return Response.json({ error: "Missing signed transaction." }, { status: 400 });
  try {
    const signature = await sendSigned(signedTransaction);
    return Response.json({ signature, tx: explorer("tx", signature) });
  } catch (e) {
    const msg = (e as Error).message;
    return Response.json({ error: msg.includes("insufficient") || msg.includes("0x1") ? "Not enough devnet SOL. Get some free at faucet.solana.com." : msg }, { status: 400 });
  }
}
