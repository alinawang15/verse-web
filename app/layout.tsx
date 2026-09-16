import type { Metadata } from "next";
import { Archivo, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { Providers } from "./providers";

const archivo = Archivo({
  variable: "--font-archivo",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800", "900"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains",
  subsets: ["latin"],
  weight: ["500", "700"],
  display: "swap",
});

const DESCRIPTION =
  "Track pages. Compete with friends. Build a reading streak.";

export const metadata: Metadata = {
  metadataBase: new URL("https://versereading.com"),
  title: "Verse: Strava for readers",
  description: DESCRIPTION,
  openGraph: {
    type: "website",
    siteName: "Verse",
    url: "/",
    title: "Verse: Strava for readers",
    description: DESCRIPTION,
    images: [{ url: "/og.png", width: 1200, height: 630, alt: "Verse: Strava for readers" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Verse: Strava for readers",
    description: DESCRIPTION,
    images: ["/og.png"],
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${archivo.variable} ${jetbrainsMono.variable} h-full`}
    >
      <body className="min-h-full flex flex-col">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
