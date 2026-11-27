"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  BarChart3,
  Download,
  FileSpreadsheet,
  FileText,
  KeyRound,
  LayoutGrid,
  Loader2,
  Lock,
  LogOut,
  Menu,
  Plus,
  ShieldCheck,
  X,
} from "lucide-react";
import { SessionUser } from "@/types/budget";
import { cn } from "@/lib/utils";
import { PasswordModal } from "@/components/ui/password-modal";

interface AppHeaderProps {
  user: SessionUser;
  onOpenNewEntity?: () => void;
}

export function AppHeader({ user, onOpenNewEntity }: AppHeaderProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [backingUp, setBackingUp] = useState(false);

  const isDirector = user.role === "director";

  const handleBackupDownload = async () => {
    setBackingUp(true);
    try {
      const res = await fetch("/api/backup", { cache: "no-store" });
      if (!res.ok) {
        return;
      }
      const blob = await res.blob();
      const cd = res.headers.get("content-disposition") || "";
      const match = cd.match(/filename="([^"]+)"/);
      const fileName = match?.[1] || `backup-orcamento-rafitec-${new Date().toISOString().slice(0, 10)}.json`;

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } finally {
      setBackingUp(false);
    }
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <>
      <header className="glass-panel sticky top-0 z-40">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2">
          {/* Logo e Identidade Visual Icy Daylight Executive */}
          <Link
            href={isDirector ? "/resumo" : "/orcamento"}
            className="flex items-center gap-2.5 sm:gap-3 shrink-0 min-w-0"
          >
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#0F2B7B] via-[#2563EB] to-[#00D2FF] flex items-center justify-center text-white shadow-[0_10px_22px_-6px_rgba(15,43,123,0.5)] ring-2 ring-white/80 shrink-0">
              <Activity className="w-5 h-5 stroke-[2.5]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-heading font-extrabold text-sm sm:text-lg tracking-tight text-[#081940] truncate">
                  Orçamento <span className="text-[#2563EB]">Industrial</span>
                </h1>
                <span
                  className={cn(
                    "hidden sm:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border shrink-0 backdrop-blur-md",
                    isDirector
                      ? "bg-blue-600/10 text-[#1D4ED8] border-blue-500/25"
                      : "bg-amber-500/12 text-amber-900 border-amber-400/40"
                  )}
                >
                  <ShieldCheck className="w-3 h-3" />
                  {isDirector ? "Diretor Industrial" : "Orçamento"}
                </span>
              </div>
              <p className="text-[11px] font-semibold text-[#52658B] hidden md:block truncate">
                {user.displayName} • Comparativo Semestral e Gestão por Entidade
              </p>
            </div>
          </Link>

          {/* Navegação Desktop (Cápsulas Glossy 3D) */}
          <nav className="hidden md:flex items-center gap-2 shrink-0" aria-label="Navegação Principal">
            <Link
              href="/resumo"
              className={cn(
                "glossy-pill px-4 py-2 text-xs gap-1.5 min-h-[44px]",
                pathname.startsWith("/resumo") ? "glossy-pill-navy" : "glossy-pill-white"
              )}
            >
              <LayoutGrid className="w-4 h-4 shrink-0" />
              <span>Resumo Diretoria</span>
            </Link>

            <Link
              href="/justificativa"
              className={cn(
                "glossy-pill px-4 py-2 text-xs gap-1.5 min-h-[44px]",
                pathname.startsWith("/justificativa") || pathname.startsWith("/comparativo")
                  ? "glossy-pill-navy"
                  : "glossy-pill-white"
              )}
            >
              <FileText className="w-4 h-4 shrink-0" />
              <span>Justificativa</span>
            </Link>

            {isDirector ? (
              <>
                <button
                  type="button"
                  disabled
                  aria-disabled="true"
                  title="Tela bloqueada temporariamente para evitar erros de preenchimento"
                  className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100/90 text-slate-400 px-3.5 py-2 text-xs font-extrabold gap-1.5 min-h-[44px] opacity-65 cursor-not-allowed select-none"
                >
                  <BarChart3 className="w-4 h-4 shrink-0" />
                  <span>Dashboard Mensal</span>
                  <Lock className="w-3 h-3 shrink-0 text-slate-400" />
                </button>

                <button
                  type="button"
                  disabled
                  aria-disabled="true"
                  title="Tela bloqueada temporariamente para evitar erros de preenchimento"
                  className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100/90 text-slate-400 px-3.5 py-2 text-xs font-extrabold gap-1.5 min-h-[44px] opacity-65 cursor-not-allowed select-none"
                >
                  <FileSpreadsheet className="w-4 h-4 shrink-0" />
                  <span>Orçamento</span>
                  <Lock className="w-3 h-3 shrink-0 text-slate-400" />
                </button>
              </>
            ) : (
              <Link
                href="/orcamento"
                className={cn(
                  "glossy-pill px-4 py-2 text-xs gap-1.5 min-h-[44px]",
                  pathname.startsWith("/orcamento") ? "glossy-pill-blue" : "glossy-pill-white"
                )}
              >
                <FileSpreadsheet className="w-4 h-4 shrink-0" />
                <span>Orçamento</span>
              </Link>
            )}

            {onOpenNewEntity && (
              <button
                type="button"
                onClick={onOpenNewEntity}
                className="glossy-pill glossy-pill-amber px-4 py-2 text-xs gap-1.5 min-h-[44px]"
              >
                <Plus className="w-4 h-4 stroke-[3]" />
                <span>Nova Entidade</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                void handleBackupDownload();
              }}
              disabled={backingUp}
              className="glossy-pill glossy-pill-white px-3.5 py-2 text-xs gap-1.5 min-h-[44px] cursor-pointer disabled:opacity-60"
              title="Baixar backup completo dos dados em JSON"
            >
              {backingUp ? (
                <Loader2 className="w-4 h-4 text-sky-700 animate-spin" />
              ) : (
                <Download className="w-4 h-4 text-sky-700" />
              )}
              <span className="hidden lg:inline">Backup JSON</span>
            </button>

            <button
              type="button"
              onClick={() => setPasswordModalOpen(true)}
              className="glossy-pill glossy-pill-white px-3.5 py-2 text-xs gap-1.5 min-h-[44px]"
              title="Alterar minha senha"
            >
              <KeyRound className="w-4 h-4 text-slate-700" />
              <span className="hidden lg:inline">Senha</span>
            </button>

            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="glossy-pill glossy-pill-red px-3.5 py-2 text-xs gap-1.5 min-h-[44px]"
              title="Sair do sistema"
            >
              <LogOut className="w-4 h-4" />
              <span>Sair</span>
            </button>
          </nav>

          {/* Ações Mobile (Botão rápido + Menu Drawer com Touch Target 44px) */}
          <div className="flex md:hidden items-center gap-1.5 shrink-0">
            {onOpenNewEntity && (
              <button
                type="button"
                onClick={onOpenNewEntity}
                className="glossy-pill glossy-pill-amber px-3 py-2 text-xs gap-1 min-h-[44px]"
                aria-label="Adicionar nova entidade"
              >
                <Plus className="w-4 h-4 stroke-[3]" />
                <span>Entidade</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="glossy-pill glossy-pill-white w-11 h-11 min-h-[44px] min-w-[44px] flex items-center justify-center"
              aria-label={mobileMenuOpen ? "Fechar menu" : "Abrir menu"}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Drawer Mobile em Overlay sem empurrar a página */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-200 bg-white/95 backdrop-blur-xl px-4 py-4 space-y-2.5 shadow-lg">
            <div className="flex items-center justify-between px-2 pb-2 border-b border-slate-100">
              <div>
                <p className="text-xs font-black text-slate-950">{user.displayName}</p>
                <p className="text-[11px] font-semibold text-slate-600">
                  {isDirector ? "Perfil: Diretor Industrial" : "Perfil: Orçamento"}
                </p>
              </div>
            </div>

            <Link
              href="/resumo"
              onClick={() => setMobileMenuOpen(false)}
              className={cn(
                "glossy-pill w-full py-2.5 px-4 text-xs gap-2 min-h-[44px]",
                pathname.startsWith("/resumo") ? "glossy-pill-navy" : "glossy-pill-white"
              )}
            >
              <LayoutGrid className="w-4 h-4" />
              <span>Resumo Diretoria</span>
            </Link>

            <Link
              href="/justificativa"
              onClick={() => setMobileMenuOpen(false)}
              className={cn(
                "glossy-pill w-full py-2.5 px-4 text-xs gap-2 min-h-[44px]",
                pathname.startsWith("/justificativa") || pathname.startsWith("/comparativo")
                  ? "glossy-pill-navy"
                  : "glossy-pill-white"
              )}
            >
              <FileText className="w-4 h-4" />
              <span>Justificativa</span>
            </Link>

            {isDirector ? (
              <>
                <button
                  type="button"
                  disabled
                  aria-disabled="true"
                  title="Tela bloqueada temporariamente para evitar erros de preenchimento"
                  className="inline-flex items-center justify-between w-full py-2.5 px-4 rounded-full border border-slate-200 bg-slate-100/90 text-slate-400 text-xs font-extrabold min-h-[44px] opacity-65 cursor-not-allowed select-none"
                >
                  <span className="inline-flex items-center gap-2">
                    <BarChart3 className="w-4 h-4" />
                    <span>Dashboard Mensal</span>
                  </span>
                  <Lock className="w-3.5 h-3.5 text-slate-400" />
                </button>

                <button
                  type="button"
                  disabled
                  aria-disabled="true"
                  title="Tela bloqueada temporariamente para evitar erros de preenchimento"
                  className="inline-flex items-center justify-between w-full py-2.5 px-4 rounded-full border border-slate-200 bg-slate-100/90 text-slate-400 text-xs font-extrabold min-h-[44px] opacity-65 cursor-not-allowed select-none"
                >
                  <span className="inline-flex items-center gap-2">
                    <FileSpreadsheet className="w-4 h-4" />
                    <span>Alimentar Orçamento</span>
                  </span>
                  <Lock className="w-3.5 h-3.5 text-slate-400" />
                </button>
              </>
            ) : (
              <Link
                href="/orcamento"
                onClick={() => setMobileMenuOpen(false)}
                className={cn(
                  "glossy-pill w-full py-2.5 px-4 text-xs gap-2 min-h-[44px]",
                  pathname.startsWith("/orcamento") ? "glossy-pill-blue" : "glossy-pill-white"
                )}
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Alimentar Orçamento</span>
              </Link>
            )}

            <div className="grid grid-cols-3 gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  void handleBackupDownload();
                }}
                disabled={backingUp}
                className="glossy-pill glossy-pill-white w-full py-2.5 px-2.5 text-xs gap-1.5 min-h-[44px] disabled:opacity-60"
              >
                {backingUp ? (
                  <Loader2 className="w-4 h-4 text-sky-700 animate-spin" />
                ) : (
                  <Download className="w-4 h-4 text-sky-700" />
                )}
                <span>Backup</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setPasswordModalOpen(true);
                }}
                className="glossy-pill glossy-pill-white w-full py-2.5 px-2.5 text-xs gap-1.5 min-h-[44px]"
              >
                <KeyRound className="w-4 h-4" />
                <span>Senha</span>
              </button>

              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                className="glossy-pill glossy-pill-red w-full py-2.5 px-2.5 text-xs gap-1.5 min-h-[44px]"
              >
                <LogOut className="w-4 h-4" />
                <span>Sair</span>
              </button>
            </div>
          </div>
        )}
      </header>

      <PasswordModal isOpen={passwordModalOpen} onClose={() => setPasswordModalOpen(false)} />
    </>
  );
}
