import "./globals.css";
import type { Metadata, Viewport } from "next";
import { Outfit, Inter } from "next/font/google";

const outfit = Outfit({
  subsets: ["latin"],
  variable: "--font-outfit",
  display: "swap",
  weight: ["500", "600", "700", "800"],
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "Orçamento Industrial | Dashboard Executivo & Gestão por Entidade",
  description:
    "Plataforma responsiva de acompanhamento executivo semestral e alimentação mensal de orçamento industrial por entidade.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0284c7",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="pt-BR"
      className={`${outfit.variable} ${inter.variable}`}
      style={{ colorScheme: "light" }}
    >
      <body className="antialiased min-h-screen custom-scrollbar bg-slate-50 text-slate-900">
        {children}
      </body>
    </html>
  );
}
