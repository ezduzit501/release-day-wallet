/**
 * The problem, with sources. Only facts from the cited public documents.
 */
export const RELEASE_CARD_FACTS = {
  summary:
    "In October 2021 the CFPB ordered JPay, a prison financial services company, to pay $4 million in consumer redress and a $2 million penalty over fees on its release cards.",
  details: [
    "Release cards are prepaid debit cards given to people leaving prison or jail, replacing cash or checks.",
    "In some states people were required to take their gate money, the state funds meant for basic needs after release, on these cards.",
    "JPay charged people fees to get at their own money, and some fees were charged before the cards were even loaded.",
    "About 1.2 million release cards were issued since 2011.",
  ],
  sources: [
    {
      label: "CFPB press release: CFPB Penalizes JPay",
      url: "https://www.consumerfinance.gov/about-us/newsroom/cfpb-penalizes-jpay-for-siphoning-taxpayer-funded-benefits-intended-to-help-people-re-enter-society-after-incarceration",
    },
    {
      label: "CFPB consent order, In the Matter of JPay, LLC (Oct. 2021)",
      url: "https://files.consumerfinance.gov/f/documents/cfpb_jpay-llc_consent-order_2021-10.pdf",
    },
  ],
} as const;

/** What a Release Day user pays, and who covers the rest. */
export const RELEASE_DAY_COSTS = [
  { label: "Opening the wallet", user: "$0", who: "Operator sponsors the account reserve" },
  { label: "Claiming family money", user: "$0", who: "Operator pays the network fee" },
  { label: "Paying a merchant (MPP)", user: "$0", who: "Operator is the MPP fee payer" },
  { label: "Checking your balance", user: "$0", who: "Free to read from the network" },
  { label: "Monthly fee", user: "$0", who: "None" },
] as const;
