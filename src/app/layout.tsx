import type { Metadata } from "next";
import { connection } from "next/server";
import { headers } from "next/headers";
import { Header, Footer } from "@/components";
import SessionGuard from "@/components/SessionGuard";
import CookieBanner from "@/components/CookieBanner";
import { ChatWidget } from "@/modules/chat/ui";
import "./globals.css";
import { OPEN_GRAPH_BASE, SITE_NAME } from "@/lib/metadata";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://emruz.com";
// Software first (#113): the default title and description name the products; consulting stays in the keywords
const SITE_TITLE = `${SITE_NAME} | Private AI tools: Motiv, Motiv Brain and kits`;
const SITE_DESCRIPTION =
  "Emruz makes private AI tools that work together: Motiv records and transcribes meetings on your computer, Motiv Brain gives your AI tools a memory, and Emruz kits check every release. Security, cloud and AI consulting for businesses.";

export const metadata: Metadata = {
  title: {
    default: SITE_TITLE,
    template: `%s | ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  keywords: [
    "Motiv",
    "private AI meeting assistant",
    "Motiv Brain",
    "Claude skills",
    "vCISO",
    "security consulting",
    "GRC",
    "cloud strategy",
    "AI advisory",
    "cybersecurity",
    "compliance",
  ],
  metadataBase: new URL(SITE_URL),
  // Link previews (#130): no title, description or image here, so Next.js fills og:title and twitter:title from each
  // page's own title (with the " | Emruz" template), and the opengraph-image routes supply the image. Product pages
  // use pageMetadata from @/lib/metadata for a preview title without the template.
  openGraph: OPEN_GRAPH_BASE,
  twitter: {
    card: "summary_large_image",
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
        <body data-chat-embed className="h-full text-heading antialiased">{children}</body>
      </html>
    );
  }
  return (
    <html lang="en" className="h-full" data-scroll-behavior="smooth">
      <head>
        <link rel="icon" href="/favicon.ico" sizes="32x32" />
      </head>
      <body className="min-h-full flex flex-col bg-page text-heading antialiased">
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
