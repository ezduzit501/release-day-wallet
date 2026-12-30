"use client";
import dynamic from "next/dynamic";

/** The wallet screens use Web Crypto and localStorage, so they render in the browser only. */
export const FamilyFlow = dynamic(() => import("@/app/family/FamilyFlow"), {
  ssr: false,
  loading: () => <main className="narrow"><p className="muted">Loading…</p></main>,
});

export const ReleaseFlow = dynamic(() => import("@/app/r/ReleaseFlow"), {
  ssr: false,
  loading: () => <main className="narrow"><p className="muted">Opening your kit…</p></main>,
});
