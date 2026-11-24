"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Activity, AlertTriangle, ArrowRight, Lock, User } from "lucide-react";

export function LoginForm() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const json = (await res.json()) as { error?: string; redirectTo?: string };
      if (!res.ok) {
        setError(json.error || "Usuário ou senha inválidos.");
        return;
      }
      router.push(json.redirectTo || "/orcamento");
      router.refresh();
    } catch {
      setError("Não foi possível conectar ao servidor.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="chrome-card w-full max-w-md p-6 sm:p-8 bg-white">
      <div className="flex flex-col items-center text-center mb-6">
        <div className="w-14 h-14 rounded-2xl glossy-pill-blue flex items-center justify-center text-white shadow-lg shadow-sky-500/25 mb-3">
          <Activity className="w-7 h-7 stroke-[2.5]" />
        </div>
        <h1 className="font-heading font-black text-2xl text-slate-950 tracking-tight">
          Orçamento <span className="text-sky-600">Industrial</span>
        </h1>
        <p className="text-xs sm:text-sm text-slate-600 font-semibold mt-1">
          Acesso restrito para Diretoria Industrial e Equipe de Orçamento
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="username"
            className="block text-xs uppercase tracking-wider font-extrabold text-slate-700 mb-1.5"
          >
            Usuário
          </label>
          <div className="relative">
            <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="username"
              name="username"
              type="text"
              autoComplete="username"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="diretor ou orcamento"
              className="w-full text-base md:text-sm pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-950 font-semibold focus:outline-none focus:ring-2 focus:ring-sky-500 min-h-[44px]"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="password"
            className="block text-xs uppercase tracking-wider font-extrabold text-slate-700 mb-1.5"
          >
            Senha
          </label>
          <div className="relative">
            <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Digite sua senha"
              className="w-full text-base md:text-sm pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-950 font-semibold focus:outline-none focus:ring-2 focus:ring-sky-500 min-h-[44px]"
            />
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-center gap-2 text-xs font-bold text-rose-800 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5"
          >
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="glossy-pill glossy-pill-blue w-full py-3 px-5 text-sm gap-2 min-h-[48px] mt-2"
        >
          <span>{loading ? "Validando acesso..." : "Entrar no Sistema"}</span>
          <ArrowRight className="w-4 h-4 stroke-[2.5]" />
        </button>
      </form>

      <div className="mt-6 pt-4 border-t border-slate-200 text-[11px] text-slate-600 font-semibold text-center leading-relaxed">
        O painel executivo principal é liberado exclusivamente para o perfil{" "}
        <strong className="text-slate-900">Diretor Industrial</strong>. O perfil{" "}
        <strong className="text-slate-900">Orçamento</strong> acessa diretamente a alimentação mensal e o cadastro de entidades.
      </div>
    </div>
  );
}
