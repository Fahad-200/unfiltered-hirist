import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

function getSiteUrl(): URL {
  try {
    return new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000");
  } catch {
    return new URL("http://localhost:3000");
  }
}

export const metadata: Metadata = {
  metadataBase: getSiteUrl(),
  applicationName: "Unfiltered",
  title: {
    default: "Unfiltered | Hirist Job Intelligence",
    template: "%s | Unfiltered",
  },
  description:
    "Explore Hirist job intelligence with application outcomes, salary insights, skill gaps, career paths and AI voice debriefs.",
  keywords: [
    "Unfiltered",
    "Hirist job intelligence",
    "tech job search",
    "salary insights",
    "application analytics",
    "skill gap analysis",
    "career paths",
    "MCP",
  ],
  openGraph: {
    type: "website",
    siteName: "Unfiltered",
    title: "Unfiltered | Hirist Job Intelligence",
    description: "What the job post won't tell you. Explore application, salary and skill insights.",
    url: "/",
    images: [{ url: "/unfiltered-social.png", width: 1200, height: 630, alt: "Unfiltered job intelligence" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Unfiltered | Hirist Job Intelligence",
    description: "Application outcomes, salary insights, skill gaps and career paths.",
    images: ["/unfiltered-social.png"],
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-ink text-paper">{children}</body>
    </html>
  );
}
