import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, Montserrat, Geist_Mono } from "next/font/google";
import "./globals.css";

const displayFont = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600"],
  style: ["normal", "italic"],
  variable: "--font-display-var",
  display: "swap",
});

const bodyFont = Montserrat({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-body-var",
  display: "swap",
});

const monoFont = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-mono-var",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Ori Protocol — Agent Trust, On-Chain",
  description:
    "Ori is the credential protocol for AI agents. Score. Bind. Slash. Verify. Live on Solana devnet.",
};

export const viewport: Viewport = {
  themeColor: "#00091E",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={`${displayFont.variable} ${bodyFont.variable} ${monoFont.variable}`}
    >
      <body className="antialiased bg-navy text-offwhite font-body">
        {children}
      </body>
    </html>
  );
}
