import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "GATE EC — PYQ & Test Platform",
  description: "Topicwise GATE EC PYQ archive, difficulty tagging, and full 3-hour year-wise test series.",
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
