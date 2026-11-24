import React from "react";
import Link from "next/link";
import { ArrowLeft, Lock } from "lucide-react";

export default function PrivacyPage() {
  return (
    <main className="max-w-3xl mx-auto px-4 py-10 space-y-6">
      <Link href="/login" className="glossy-pill glossy-pill-white px-4 py-2 text-xs gap-1.5 min-h-[44px]">
        <ArrowLeft className="w-4 h-4" />
        <span>Voltar</span>
      </Link>

      <article className="chrome-card p-6 sm:p-8 space-y-4">
        <div className="flex items-center gap-2.5 pb-3 border-b border-slate-200">
          <Lock className="w-6 h-6 text-sky-700" />
          <h1 className="font-heading font-black text-xl sm:text-2xl text-slate-950">
            Privacidade e Segurança (LGPD)
          </h1>
        </div>
        <p className="text-sm text-slate-700 leading-relaxed">
          As credenciais de acesso são armazenadas com derivação criptográfica scrypt e as sessões utilizam cookies HttpOnly assinados com HMAC-SHA256 e controle de revogação no servidor.
        </p>
        <p className="text-sm text-slate-700 leading-relaxed">
          Todas as tabelas do banco de dados possuem Row Level Security restritivo habilitado e acesso anônimo direto bloqueado, operando exclusivamente via camada de servidor autenticada.
        </p>
        <p className="text-sm text-slate-700 leading-relaxed">
          Cálculos estatísticos de tendência, alertas de desvio e simulações de cenários são executados localmente no servidor da aplicação, sem compartilhamento de séries financeiras ou segredos industriais com provedores externos de inteligência artificial.
        </p>
      </article>
    </main>
  );
}
