import type { Metadata, Viewport } from "next";
import { Noto_Sans_Bengali, Noto_Sans_Devanagari, Red_Hat_Display, Red_Hat_Text } from "next/font/google";
import { SITE } from "@/lib/site";
import "./globals.css";

const text = Red_Hat_Text({ variable: "--font-text", subsets: ["latin", "latin-ext"] });
const head = Red_Hat_Display({ variable: "--font-head", subsets: ["latin", "latin-ext"] });
const deva = Noto_Sans_Devanagari({ variable: "--font-deva", subsets: ["devanagari"], preload: false });
const beng = Noto_Sans_Bengali({ variable: "--font-beng", subsets: ["bengali"], preload: false });

const description = "Live weather, explainable risk estimates and official warnings in one place, with practical advice for farmers, travelers, students and everyone else.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: "SKYGUARD AI: Predict. Prepare. Protect.", template: "%s, SKYGUARD AI" },
  description,
  applicationName: "SKYGUARD AI",
  openGraph: { title: "SKYGUARD AI", description, type: "website", siteName: "SKYGUARD AI" },
  twitter: { card: "summary_large_image", title: "SKYGUARD AI", description },
};
export const viewport: Viewport = { themeColor: "#07111f", colorScheme: "dark" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${text.variable} ${head.variable} ${deva.variable} ${beng.variable} antialiased`}>
      <body>{children}</body>
    </html>
  );
}
