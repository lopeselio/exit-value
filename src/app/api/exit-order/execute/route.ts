import { executeRecurring } from "@/lib/orders";

/** Hand the wallet-signed order to Jupiter to land on Solana. */
export async function POST(req: Request) {
  const { requestId, signedTransaction } = (await req.json().catch(() => ({}))) as { requestId?: string; signedTransaction?: string };
  if (!requestId || !signedTransaction) return Response.json({ error: "Missing signed transaction." }, { status: 400 });
  try {
    const r = await executeRecurring(requestId, signedTransaction);
    if (r.status && r.status !== "Success") return Response.json({ error: r.error ?? `Order ${r.status}` }, { status: 400 });
    return Response.json(r);
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
}
