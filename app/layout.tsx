/**
 * Root layout for MPSS application (Server Component)
 * Handles document metadata, Inter font preloading, and mounts LayoutShell.
 */
import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import LayoutShell from "@/components/layout/layout-shell";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "MPSS | My Profile Sourcing Solutions",
    template: "%s | MPSS Sourcing Solutions",
  },
  description:
    "Custom apparel sourcing, Tirupur manufacturing, 2D T-shirt Design Studio, and AQL 2.5 garment quality inspection services.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#FBF3E8",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col font-sans bg-[#FBF3E8] text-[#1F1F1F]">
        <LayoutShell>{children}</LayoutShell>
      </body>
    </html>
  );
}
