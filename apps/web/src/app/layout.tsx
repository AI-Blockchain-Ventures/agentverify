import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { AuthProvider } from "@/components/auth/AuthProvider";
import { CookieBanner } from "@/components/CookieBanner";
import { LayoutChrome } from "@/components/layout/LayoutChrome";
import "./globals.css";
import { OG_IMAGE } from "@/lib/seo";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const SITE_URL = "https://aimodularity.com/agentverify/";
// Kept under the length Google shows (about 60 / 155 characters); test/seo.test.mjs checks it.
const HOME_TITLE = "Agent Verify — AI Agent Security & Claude Code Guard";
const DESCRIPTION =
  "Stop Claude Code, Cursor and Codex from leaking your keys or running risky commands, test whether your agents can be tricked, and scan AI agents and MCP configs. Free.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: HOME_TITLE,
    template: "%s — Agent Verify",
  },
  description: DESCRIPTION,
  alternates: { canonical: SITE_URL },
  keywords: [
    "AI agent security",
    "Claude Code security",
    "Cursor security",
    "AI coding agent guard",
    "MCP security",
    "AI agent scanner",
    "prompt injection",
    "LLM security",
  ],
  authors: [{ name: "AI Blockchain Ventures LLC" }],
  icons: {
    icon: "https://aimodularity.com/agentverify/agentverify-icon.png",
    shortcut: "https://aimodularity.com/agentverify/agentverify-icon.png",
    apple: "https://aimodularity.com/agentverify/agentverify-icon.png",
  },

  // Open Graph metadata for social sharing
  openGraph: {
    title: HOME_TITLE,
    description: DESCRIPTION,
    url: SITE_URL,
    siteName: "Agent Verify",
    images: [OG_IMAGE],
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: HOME_TITLE,
    description: DESCRIPTION,
    images: [OG_IMAGE.url],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="icon" href="/agentverify/agentverify-icon.png" />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  var stored = localStorage.getItem('av_theme');
                  var preferred = window.matchMedia('(prefers-color-scheme: dark)').matches 
                    ? 'dark' : 'light';
                  var theme = stored || preferred;
                  document.documentElement.classList.add(theme);
                } catch(e) {}
              })()
            `,
          }}
        />
        <link rel="shortcut icon" href="/agentverify/agentverify-icon.png" />
        <link rel="apple-touch-icon" href="/agentverify/agentverify-icon.png" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />


      </head>
      <body className={`${inter.variable} min-h-full antialiased`}>
        <AuthProvider>
          <CookieBanner />
          <LayoutChrome>{children}</LayoutChrome>
        </AuthProvider>
      </body>
    </html>
  );
}
