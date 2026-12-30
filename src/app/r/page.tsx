import type { Metadata } from "next";
import { ReleaseFlow } from "@/components/ClientOnly";

export const metadata: Metadata = { title: "Your release day money · Release Day", referrer: "no-referrer" };

export default function ReleasePage() {
  return <ReleaseFlow />;
}
