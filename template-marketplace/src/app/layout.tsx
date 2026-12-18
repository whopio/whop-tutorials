import type { Metadata } from "next";
import { Archivo, DM_Sans } from "next/font/google";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import "./globals.css";

// Both are variable fonts. The optical size (opsz) and width (wdth) axes are
// loaded too: globals.css narrows Archivo with font-variation-settings "wdth".
const dmSans = DM_Sans({
  subsets: ["latin"],
  axes: ["opsz"],
  variable: "--dm-sans",
});

const archivo = Archivo({
  subsets: ["latin"],
  axes: ["wdth"],
  variable: "--archivo",
});

export const metadata: Metadata = {
  title: "Stax: Templates for every tool",
  description:
    "The marketplace for Notion templates, Figma kits, Webflow clones, Framer sites, and code starters.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${dmSans.variable} ${archivo.variable} h-full antialiased`}
    >
      <body>
        <div id="storefront" className="flex min-h-dvh flex-col">
          <a className="skip-link" href="#content">Skip to content</a>
          <Header />
          <div id="content" className="flex-1">{children}</div>
          <Footer />
        </div>
      </body>
    </html>
  );
}
