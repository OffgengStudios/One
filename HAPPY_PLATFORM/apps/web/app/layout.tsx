import type { Metadata } from "next";

// Montserrat for headings only (body stays Arial), self-hosted so it loads
// under the font-src 'self' policy and on slow connections. Latin-ext covers
// Ghanaian letters such as ɛ and ɔ in names.
import "@fontsource/montserrat/latin-600.css";
import "@fontsource/montserrat/latin-700.css";
import "@fontsource/montserrat/latin-ext-600.css";
import "@fontsource/montserrat/latin-ext-700.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "HAPPY Management Platform",
  description: "Programme management platform for HAPPY operations",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="font-sans">{children}</body>
    </html>
  );
}
