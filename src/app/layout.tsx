import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "lyrquick — lyric memory & typing game",
  description:
    "Write the next line before the music catches up. A pen-and-paper multiplayer lyric recall game synced with Spotify and LRCLIB.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="antialiased text-ink selection:bg-marker selection:text-ink font-sans">
        {children}
      </body>
    </html>
  );
}
