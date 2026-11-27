import React from "react";
import Link from "next/link";

export function AppFooter() {
  return (
    <footer className="border-t border-white/75 bg-white/45 backdrop-blur-md py-5 text-center text-xs text-[#52658B] mt-8">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row items-center gap-1 sm:gap-2">
          <span className="font-bold text-[#081940]">Orçamento Industrial</span>
          <span className="hidden sm:inline text-[#0B1B3F]/20">/</span>
          <span>Planejamento e Controle Semestral por Entidade</span>
        </div>
        <div className="flex items-center gap-4 text-[#4B5D82] font-semibold">
          <Link href="/legal/termos" className="hover:text-[#2563EB] transition-colors">
            Termos de Uso
          </Link>
          <Link href="/legal/privacidade" className="hover:text-[#2563EB] transition-colors">
            Privacidade LGPD
          </Link>
        </div>
      </div>
    </footer>
  );
}
