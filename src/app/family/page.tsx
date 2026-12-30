import type { Metadata } from "next";
import { FamilyFlow } from "@/components/ClientOnly";

export const metadata: Metadata = { title: "Send money for release day · Release Day" };

export default function FamilyPage() {
  return <FamilyFlow />;
}
