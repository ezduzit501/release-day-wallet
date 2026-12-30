import { NETWORK, USDC, USDC_SAC, explorerAccount } from "@/lib/config";
import { MERCHANTS } from "@/lib/merchants";
import { json, errorResponse } from "@/lib/server/http";
import { loadAccountOrNull, merchantAccounts, operatorKeypair, usdcBalance, xlmBalance } from "@/lib/server/operator";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Public health and configuration, so anyone can check what the demo runs on. */
export async function GET() {
  try {
    const operator = operatorKeypair().publicKey();
    const merchants = merchantAccounts();
    const [op, ...ms] = await Promise.all([
      loadAccountOrNull(operator),
      ...MERCHANTS.map((m) => loadAccountOrNull(merchants[m.id])),
    ]);
    return json({
      network: NETWORK.id,
      horizon: NETWORK.horizonUrl,
      rpc: NETWORK.rpcUrl,
      usdc: { code: USDC.code, issuer: USDC.issuer, sac: USDC_SAC },
      operator: {
        account: operator,
        explorer: explorerAccount(operator),
        funded: op !== null,
        xlm: xlmBalance(op),
        usdc: usdcBalance(op),
      },
      merchants: MERCHANTS.map((m, i) => ({
        id: m.id,
        name: m.name,
        account: merchants[m.id],
        explorer: explorerAccount(merchants[m.id]),
        ready: usdcBalance(ms[i]) !== null,
        usdcReceived: usdcBalance(ms[i]),
        endpoint: `/api/merchants/${m.id}`,
      })),
      ready: op !== null && usdcBalance(op) !== null && ms.every((a) => usdcBalance(a) !== null),
    });
  } catch (e) {
    return errorResponse(e);
  }
}
