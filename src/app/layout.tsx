import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import "./globals.css";

export const metadata: Metadata = {
  title: "Release Day: gate money without the fees",
  description:
    "Family sends money before release. It unlocks on release day. No bank, no seed phrase, no fees. Built on Stellar with MPP checkout.",
  robots: { index: false },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0f5c3f" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <div className="testnet-bar">
          Demo on Stellar testnet. Test money only, nothing here is real money. <Link href="/status">Proof on chain</Link>
        </div>
        <nav className="nav">
          <Link href="/" className="brand">
            <Logo /> Release Day
          </Link>
          <div className="nav-links">
            <Link href="/family">Send money</Link>
            <Link href="/how">How it works</Link>
            <Link href="/status">Status</Link>
          </div>
        </nav>
        {children}
        <footer className="footer">
          Release Day is a hackathon prototype by Reclaimed Ventures LLC, Conway, Arkansas. Testnet only. Demo merchants are
          fictional. Not a bank or money transmitter. Source:{" "}
          <a href="https://github.com/ezduzit501/release-day-wallet">github.com/ezduzit501/release-day-wallet</a>
        </footer>
      </body>
    </html>
  );
}
