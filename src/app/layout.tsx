import type { Metadata } from "next";
import { connection } from "next/server";
import { headers } from "next/headers";
import { Header, Footer } from "@/components";
import SessionGuard from "@/components/SessionGuard";
import CookieBanner from "@/components/CookieBanner";
import { ChatWidget } from "@/modules/chat/ui";
import "./globals.css";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://emruz.com";
const SITE_NAME = "Emruz";
const SITE_DESCRIPTION =
  "Strategy and execution. Technical clarity without the overhead. Emruz helps organizations understand and evolve their security, cloud, and AI landscape.";

export const metadata: Metadata = {
  title: {
    default: `${SITE_NAME} | Security, Cloud & AI Consulting`,
    template: `%s | ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  keywords: [
    "vCISO",
    "security consulting",
    "GRC",
    "cloud strategy",
    "AI advisory",
    "cybersecurity",
    "compliance",
  ],
  metadataBase: new URL(SITE_URL),
  openGraph: {
    type: "website",
    locale: "en_US",
    url: SITE_URL,
    siteName: SITE_NAME,
    title: `${SITE_NAME} | Security, Cloud & AI Consulting`,
    description: SITE_DESCRIPTION,
    images: [
      {
        url: `${SITE_URL}/og-image.jpg`,
        width: 1200,
        height: 630,
        alt: SITE_NAME,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: `${SITE_NAME} | Security, Cloud & AI Consulting`,
    description: SITE_DESCRIPTION,
  },
  robots: {
    index: true,
    follow: true,
  },
};

// The nonce-based CSP (src/proxy.ts) needs every page rendered per request.
export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  await connection();
  // The chat inside another site's page (#99): nothing of this site around it, on a clear page
  if ((await headers()).get("x-chat-embed") === "1") {
    return (
      <html lang="en" className="h-full">
        <body data-chat-embed className="h-full text-gray-900 antialiased">{children}</body>
      </html>
    );
  }
  return (
    <html lang="en" className="h-full" data-scroll-behavior="smooth">
      <head>
        <link rel="icon" href="/favicon.ico" sizes="32x32" />
      </head>
      <body className="min-h-full flex flex-col bg-white text-gray-900 antialiased">
        <Header />
        <main className="flex-grow">{children}</main>
        <Footer />
        <SessionGuard />
        <CookieBanner />
        <ChatWidget />
      </body>
    </html>
  );
}
