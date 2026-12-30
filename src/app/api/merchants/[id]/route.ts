import { Mppx, Store, stellar } from "@stellar/mpp/charge/server";
import { Receipt } from "mppx";
import { NETWORK, USDC_SAC, explorerTx } from "@/lib/config";
import { getMerchant, passCode, type Merchant } from "@/lib/merchants";
import { fail, errorResponse } from "@/lib/server/http";
import { merchantAccounts, mppSecretKey, operatorKeypair } from "@/lib/server/operator";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * A demo merchant checkout over MPP (Machine Payments Protocol), stellar
 * "charge" intent. First call returns 402 with the price. The wallet signs a
 * Soroban authorization for a USDC transfer and retries; the server rebuilds
 * the transaction with the operator as source (fee payer), submits it and
 * answers 200 with a Payment-Receipt header carrying the tx hash.
 *
 * The buyer's wallet holds zero XLM. That's the point.
 */
const store = Store.memory();
function makeMppx(m: Merchant) {
  return Mppx.create({
    secretKey: mppSecretKey(),
    methods: [
      stellar.charge({
        recipient: merchantAccounts()[m.id],
        currency: USDC_SAC,
        network: NETWORK.id,
        rpcUrl: NETWORK.rpcUrl,
        feePayer: { envelopeSigner: operatorKeypair() },
        store,
      }),
    ],
  });
}

const handlers = new Map<Merchant["id"], ReturnType<typeof makeMppx>>();

function mppxFor(m: Merchant) {
  let h = handlers.get(m.id);
  if (!h) {
    h = makeMppx(m);
    handlers.set(m.id, h);
  }
  return h;
}

async function handle(req: Request, id: string): Promise<Response> {
  const m = getMerchant(id);
  if (!m) return fail("No such merchant.", 404);
  try {
    const result = await mppxFor(m).charge({
      amount: m.price,
      description: `${m.name}: ${m.item} (demo merchant, Stellar testnet)`,
    })(req);
    if (result.status === 402) return result.challenge;

    // Read the settlement hash off the receipt so the pass can carry it.
    const probe = result.withReceipt(new Response(null));
    const header = probe.headers.get("Payment-Receipt");
    const hash = header ? Receipt.deserialize(header).reference : null;
    return result.withReceipt(
      Response.json(
        {
          merchant: m.name,
          item: m.item,
          price: m.price,
          demo: true,
          pass: hash ? passCode(hash, m.id) : null,
          tx: hash,
          explorer: hash ? explorerTx(hash) : null,
          issuedAt: new Date().toISOString(),
        },
        { headers: { "Cache-Control": "no-store" } },
      ),
    );
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(req, (await ctx.params).id);
}

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(req, (await ctx.params).id);
}
