"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import {
  CheckCircle2,
  Download,
  Monitor,
  PlusSquare,
  Share,
  Smartphone,
  Sparkles,
  X,
} from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
  prompt(): Promise<void>;
}

type DeviceKind = "ios" | "android" | "desktop";

const PERMANENT_DISMISS_KEY = "rafitec_pwa_install_dismissed_v1";
const SESSION_SNOOZE_KEY = "rafitec_pwa_install_snoozed_v1";

function detectDevice(): DeviceKind {
  if (typeof navigator === "undefined") return "desktop";
  const ua = navigator.userAgent || "";
  if (/iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) {
    return "ios";
  }
  if (/Android/i.test(ua)) {
    return "android";
  }
  return "desktop";
}

function isRunningAsInstalledPwa(): boolean {
  if (typeof window === "undefined") return false;
  const standaloneMedia = window.matchMedia?.("(display-mode: standalone)").matches;
  const iosStandalone = Boolean((navigator as { standalone?: boolean }).standalone);
  return Boolean(standaloneMedia || iosStandalone);
}

export function InstallAppPrompt() {
  const [visible, setVisible] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [device, setDevice] = useState<DeviceKind>("desktop");
  const [installing, setInstalling] = useState(false);
  const [installedJustNow, setInstalledJustNow] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    // Registra Service Worker para habilitar instalação PWA no Chrome/Edge/Android
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
    }

    if (isRunningAsInstalledPwa()) {
      return;
    }

    const permanentlyDismissed = window.localStorage.getItem(PERMANENT_DISMISS_KEY) === "1";
    const snoozedInSession = window.sessionStorage.getItem(SESSION_SNOOZE_KEY) === "1";

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setDevice(detectDevice());
      if (!permanentlyDismissed && !snoozedInSession) {
        setVisible(true);
      }
    };

    const handleAppInstalled = () => {
      setInstalledJustNow(true);
      setDeferredPrompt(null);
      window.localStorage.setItem(PERMANENT_DISMISS_KEY, "1");
      window.setTimeout(() => {
        setVisible(false);
      }, 1800);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleAppInstalled);

    // Exibe pop-up ao acessar (mesmo em iOS/Firefox/Edge quando beforeinstallprompt demora ou não dispara)
    let timerId: number | undefined;
    if (!permanentlyDismissed && !snoozedInSession) {
      timerId = window.setTimeout(() => {
        setDevice(detectDevice());
        setVisible(true);
      }, 750);
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleAppInstalled);
      if (timerId !== undefined) {
        window.clearTimeout(timerId);
      }
    };
  }, []);

  const handleInstallNow = async () => {
    if (!deferredPrompt) return;
    setInstalling(true);
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setInstalledJustNow(true);
        window.localStorage.setItem(PERMANENT_DISMISS_KEY, "1");
        window.setTimeout(() => setVisible(false), 1600);
      } else {
        setDeferredPrompt(null);
      }
    } finally {
      setInstalling(false);
    }
  };

  const handleSnooze = () => {
    try {
      window.sessionStorage.setItem(SESSION_SNOOZE_KEY, "1");
    } catch {
      // ignore storage quota
    }
    setVisible(false);
  };

  const handlePermanentDismiss = () => {
    try {
      window.localStorage.setItem(PERMANENT_DISMISS_KEY, "1");
    } catch {
      // ignore storage quota
    }
    setVisible(false);
  };

  if (!visible) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-label="Baixar aplicativo Orçamento Industrial"
    >
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
        {/* Topo com Gradiente Studio Lighting */}
        <div className="bg-gradient-to-br from-slate-900 via-slate-800 to-sky-900 px-5 pt-5 pb-4 text-white relative">
          <button
            type="button"
            onClick={handleSnooze}
            className="absolute top-3.5 right-3.5 w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors cursor-pointer"
            aria-label="Fechar aviso"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-3.5 pr-8">
            <Image
              src="/icons/icon-192.png"
              alt="Ícone Orçamento Rafitec"
              width={56}
              height={56}
              unoptimized
              className="w-14 h-14 rounded-2xl shadow-lg ring-2 ring-white/20 shrink-0"
            />
            <div>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wide bg-sky-500/25 text-sky-200 border border-sky-400/35">
                <Sparkles className="w-3 h-3" />
                Aplicativo PWA
              </span>
              <h2 className="font-heading font-black text-lg leading-tight mt-1">
                Baixar App no Celular ou PC
              </h2>
            </div>
          </div>
        </div>

        {/* Corpo */}
        <div className="p-5 space-y-4">
          {installedJustNow ? (
            <div className="flex items-center gap-3 p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-950">
              <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
              <div>
                <p className="font-black text-sm">Aplicativo instalado com sucesso!</p>
                <p className="text-xs font-medium text-emerald-800">
                  O atalho já está disponível no seu dispositivo.
                </p>
              </div>
            </div>
          ) : (
            <>
              <p className="text-xs sm:text-sm text-slate-600 font-medium leading-relaxed">
                Instale o <strong className="text-slate-950">Orçamento Industrial Rafitec</strong> direto na sua área de trabalho ou tela inicial para abrir em tela cheia com apenas 1 toque.
              </p>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
                  <Monitor className="w-4 h-4 text-sky-600 shrink-0" />
                  <span className="font-bold text-slate-800">PC Windows / Mac</span>
                </div>
                <div className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
                  <Smartphone className="w-4 h-4 text-violet-600 shrink-0" />
                  <span className="font-bold text-slate-800">Android e iPhone</span>
                </div>
              </div>

              {deferredPrompt ? (
                <button
                  type="button"
                  onClick={() => {
                    void handleInstallNow();
                  }}
                  disabled={installing}
                  className="glossy-pill glossy-pill-blue w-full py-3 px-4 text-sm gap-2 justify-center cursor-pointer disabled:opacity-60"
                >
                  <Download className="w-4 h-4" />
                  <span>{installing ? "Abrindo instalação..." : "Baixar e Instalar App"}</span>
                </button>
              ) : (
                <div className="rounded-2xl bg-sky-50 border border-sky-200 p-3.5 text-xs text-sky-950 space-y-2">
                  <p className="font-black text-sky-900">
                    Como instalar neste dispositivo ({device === "ios" ? "iPhone / iPad" : device === "android" ? "Android" : "PC"}):
                  </p>
                  {device === "ios" ? (
                    <ol className="space-y-1.5 font-semibold text-slate-700">
                      <li className="flex items-center gap-1.5">
                        <span className="w-5 h-5 rounded-full bg-sky-600 text-white text-[10px] font-black flex items-center justify-center shrink-0">
                          1
                        </span>
                        <span>
                          Toque no ícone{" "}
                          <Share className="inline w-3.5 h-3.5 text-sky-700 mx-0.5" />{" "}
                          <strong>Compartilhar</strong> na barra do Safari.
                        </span>
                      </li>
                      <li className="flex items-center gap-1.5">
                        <span className="w-5 h-5 rounded-full bg-sky-600 text-white text-[10px] font-black flex items-center justify-center shrink-0">
                          2
                        </span>
                        <span>
                          Selecione{" "}
                          <PlusSquare className="inline w-3.5 h-3.5 text-sky-700 mx-0.5" />{" "}
                          <strong>Adicionar à Tela de Início</strong>.
                        </span>
                      </li>
                    </ol>
                  ) : device === "android" ? (
                    <ol className="space-y-1.5 font-semibold text-slate-700">
                      <li>1. Toque no menu <strong>⋮</strong> no canto superior direito do Chrome.</li>
                      <li>2. Toque em <strong>Instalar aplicativo</strong> ou <strong>Adicionar à tela inicial</strong>.</li>
                    </ol>
                  ) : (
                    <ol className="space-y-1.5 font-semibold text-slate-700">
                      <li>
                        1. Clique no ícone de <strong>Instalar app</strong>{" "}
                        <span className="inline-block px-1.5 py-0.5 rounded bg-white border border-sky-300 text-[10px] font-black">
                          ⊕
                        </span>{" "}
                        no canto direito da barra de endereço (Chrome ou Edge).
                      </li>
                      <li>
                        2. Ou abra o menu do navegador <strong>⋮</strong> → <strong>Salvar e compartilhar</strong> → <strong>Instalar Orçamento Rafitec</strong>.
                      </li>
                    </ol>
                  )}
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={handlePermanentDismiss}
                  className="text-[11px] font-bold text-slate-500 hover:text-slate-800 underline underline-offset-2 cursor-pointer"
                >
                  Já instalei / Não mostrar mais
                </button>

                <button
                  type="button"
                  onClick={handleSnooze}
                  className="glossy-pill glossy-pill-white px-4 py-2 text-xs cursor-pointer"
                >
                  Agora não
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
