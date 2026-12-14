import type { Metadata } from "next";
import Link from "next/link";
import { Public_Sans, Source_Serif_4 } from "next/font/google";
import "./globals.css";

const sans = Public_Sans({ variable: "--font-public-sans", subsets: ["latin"] });
const serif = Source_Serif_4({ variable: "--font-source-serif", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Rule Trace",
  description: "Answers about ADGM financial regulation that follow every cross-reference and show the path.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${sans.variable} ${serif.variable} antialiased`}>
      <body className="min-h-screen font-sans" suppressHydrationWarning>
        <header className="mx-auto flex max-w-[1360px] flex-wrap items-baseline gap-x-8 gap-y-2 px-5 pt-7 sm:px-10 lg:px-14">
          <Link href="/" className="text-[1.35rem] font-bold tracking-tight">
            Rule Trace
          </Link>
          <nav className="flex gap-6 text-[0.95rem] text-muted">
            <Link href="/" className="hover:text-ink">Ask</Link>
            <Link href="/method" className="hover:text-ink">How we measured</Link>
          </nav>
        </header>
        {children}
      </body>
    </html>
  );
}
