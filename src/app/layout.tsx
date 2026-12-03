import type { Metadata } from "next";
import { Bricolage_Grotesque } from "next/font/google";
import { ConvexClientProvider } from "@/components/convex-client-provider";
import { MusicPlayer } from "@/components/music";
import { SiteFooter } from "@/components/site-footer";
import { themeInitScript } from "@/components/theme-toggle";
import "./globals.css";

const bricolage = Bricolage_Grotesque({
  variable: "--font-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Jedi Games",
  description: "Small games you can play in your browser.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${bricolage.variable} h-full antialiased`}
      // The theme script adds a "light" or "dark" class before React hydrates.
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="flex min-h-full flex-col">
        <ConvexClientProvider>{children}</ConvexClientProvider>
        <SiteFooter />
        <MusicPlayer />
      </body>
    </html>
  );
}
