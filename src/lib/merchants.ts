/**
 * Demo merchants. They're fictional and labeled as demos everywhere in the
 * UI. Each one is a real MPP charge endpoint at /api/merchants/<id> that
 * settles a real USDC transfer on Stellar testnet to its own account.
 */
export type Merchant = {
  id: "transit" | "phone" | "meal";
  name: string;
  item: string;
  price: string; // USDC, human readable, 2 decimals
  blurb: string;
  receiptLabel: string;
};

export const MERCHANTS: readonly Merchant[] = [
  {
    id: "transit",
    name: "Northline Transit",
    item: "7-day bus pass",
    price: "6.00",
    blurb: "Get to parole check-in, the DMV and job interviews this week.",
    receiptLabel: "Bus pass",
  },
  {
    id: "phone",
    name: "Day One Mobile",
    item: "30-day prepaid phone plan",
    price: "15.00",
    blurb: "A working number for your PO, employers and family.",
    receiptLabel: "Phone plan",
  },
  {
    id: "meal",
    name: "Corner Kitchen",
    item: "Hot meal",
    price: "8.00",
    blurb: "First real meal out. On family.",
    receiptLabel: "Meal",
  },
] as const;

export function getMerchant(id: string): Merchant | undefined {
  return MERCHANTS.find((m) => m.id === id);
}

/** A short, human-checkable code printed on the pass the merchant returns. */
export function passCode(txHash: string, merchantId: string): string {
  const prefix = merchantId.slice(0, 2).toUpperCase();
  return `${prefix}-${txHash.slice(0, 4).toUpperCase()}-${txHash.slice(-4).toUpperCase()}`;
}
