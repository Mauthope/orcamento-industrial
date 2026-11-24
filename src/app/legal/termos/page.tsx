import React from "react";
import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";

export default function TermsPage() {
  return (
    <main className="max-w-3xl mx-auto px-4 py-10 space-y-6">
      <Link href="/login" className="glossy-pill glossy-pill-white px-4 py-2 text-xs gap-1.5 min-h-[44px]">
        <ArrowLeft className="w-4 h-4" />
        <span>Voltar</span>
      </Link>

      <article className="chrome-card p-6 sm:p-8 space-y-4">
        <div className="flex items-center gap-2.5 pb-3 border-b border-slate-200">
          <ShieldCheck className="w-6 h-6 text-sky-700" />
          <h1 className="font-heading font-black text-xl sm:text-2xl text-slate-950">
            Termos de Uso — Orçamento Industrial
          </h1>
        </div>
        <p className="text-sm text-slate-700 leading-relaxed">
          Esta plataforma destina-se exclusivamente à gestão interna de orçamentos industriais por entidade e à visualização de comparativos semestrais pela Diretoria Industrial.
        </p>
        <p className="text-sm text-slate-700 leading-relaxed">
          O painel executivo principal possui acesso restrito ao perfil Diretor Industrial. Usuários do perfil Orçamento têm acesso à alimentação dos lançamentos mensais e ao cadastro de novas entidades.
        </p>
        <p className="text-sm text-violet-950 bg-violet-50 border border-violet-200 rounded-xl p-3.5 leading-relaxed font-medium">
          Os indicadores apresentados em destaque violeta (pré-preenchimentos de semestres futuros, bandas estatísticas P10–P90, projeções de fechamento e simulações de covariáveis) possuem caráter estritamente estimativo e assistencial, não substituindo o orçamento corporativo formalmente aprovado.
        </p>
      </article>
    </main>
  );
}
