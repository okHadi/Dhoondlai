import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Geist, Geist_Mono, Inter } from "next/font/google";
import { productConfig } from "@dhoondlai/product-config";
import { Analytics } from "../components/analytics";
import "./globals.css";

const geist = Geist({ subsets: ["latin"], variable: "--font-geist" });
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono" });
const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata: Metadata = {
  metadataBase: new URL(productConfig.publicUrl),
  title: { default: "PC part prices in Pakistan | Dhoondlai", template: "%s | Dhoondlai" },
  description: "Compare fresh PC part prices, stock, warranties, and stores across Pakistan with Dhoondlai.",
  applicationName: "Dhoondlai",
  alternates: { canonical: "/" },
  openGraph: { type: "website", siteName: "Dhoondlai", title: "PC part prices in Pakistan | Dhoondlai", description: "Find and compare PC part prices across Pakistani stores." },
  verification: process.env.NEXT_PUBLIC_GSC_VERIFICATION ? { google: process.env.NEXT_PUBLIC_GSC_VERIFICATION } : undefined,
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 } },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#FAFAFA" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en" className={`${geist.variable} ${geistMono.variable} ${inter.variable}`}><body>{children}<Analytics /></body></html>;
}
