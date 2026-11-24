import React from "react";
import Link from "next/link";

export function AppFooter() {
  return (
    <footer className="border-t border-slate-200 py-5 text-center text-xs text-slate-500 mt-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row items-center gap-1 sm:gap-2">
          <span className="font-semibold text-slate-800">Orçamento Industrial</span>
          <span className="hidden sm:inline text-slate-300">/</span>
          <span>Planejamento e Controle Semestral por Entidade</span>
        </div>
        <div className="flex items-center gap-4 text-slate-600 font-semibold">
          <Link href="/legal/termos" className="hover:text-sky-700 transition-colors">
            Termos de Uso
          </Link>
          <Link href="/legal/privacidade" className="hover:text-sky-700 transition-colors">
            Privacidade LGPD
          </Link>
        </div>
      </div>
    </footer>
  );
}
