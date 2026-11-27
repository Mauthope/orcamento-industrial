import "./globals.css";
import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import { InstallAppPrompt } from "@/components/pwa/install-app-prompt";
import { ExecutiveBackdrop } from "@/components/ui/executive-backdrop";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-plus-jakarta",
  display: "swap",
  weight: ["400", "500", "600", "700", "800"],
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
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
  themeColor: "#0a2463",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="pt-BR"
      className={`${plusJakartaSans.variable} ${jetbrainsMono.variable}`}
      style={{ colorScheme: "light" }}
    >
      <body className="antialiased min-h-screen custom-scrollbar bg-[#EEF3FB] text-[#0B1B3F] selection:bg-[#00D2FF]/25 selection:text-[#061438]">
        <ExecutiveBackdrop />
        <div className="relative z-10 min-h-screen">{children}</div>
        <InstallAppPrompt />
      </body>
    </html>
  );
}
