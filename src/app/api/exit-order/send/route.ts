import { sendSignedTransaction } from "@/lib/solana";

/** Send a wallet-signed chunk sale to Solana. */
export async function POST(req: Request) {
  const { signedTransaction } = (await req.json().catch(() => ({}))) as { signedTransaction?: string };
  if (!signedTransaction) return Response.json({ error: "Missing signed transaction." }, { status: 400 });
  try {
    return Response.json({ signature: await sendSignedTransaction(signedTransaction) });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
}
