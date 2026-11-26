import "./globals.css";
import type { Metadata, Viewport } from "next";
import { Outfit, Inter } from "next/font/google";
import { InstallAppPrompt } from "@/components/pwa/install-app-prompt";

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
  applicationName: "Orçamento Rafitec",
  appleWebApp: {
    capable: true,
    title: "Orçamento Rafitec",
    statusBarStyle: "default",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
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
        <InstallAppPrompt />
      </body>
    </html>
  );
}
