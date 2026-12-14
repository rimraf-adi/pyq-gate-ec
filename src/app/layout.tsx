import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "GATE EC PYQ Indexer — Easy / Medium / Difficult",
  description: "LaTeX-parsed GATE EC PYQs with diagrams, topicwise tags, and manual difficulty indexing.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
