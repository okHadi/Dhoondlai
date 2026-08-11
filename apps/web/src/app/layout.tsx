import type { Metadata } from "next";
import type { ReactNode } from "react";
import { productConfig } from "@dhoondlai/product-config";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(productConfig.publicUrl),
  title: {
    default: "Dhoondlai",
    template: "%s | Dhoondlai",
  },
  description: "Dhoondlai public platform.",
  robots: { index: true, follow: true },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
