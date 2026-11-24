"use client";

import React, { useState } from "react";
import { AlertTriangle, Building2, CheckCircle2, X } from "lucide-react";
import { EntityRecord, EntityType, ProductLine } from "@/types/budget";

interface EntityModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingEntity: EntityRecord | null;
  allEntities: EntityRecord[];
  onSaved: (entity: EntityRecord, isNew: boolean) => void;
}

export function EntityModal({
  isOpen,
  onClose,
  editingEntity,
  allEntities,
  onSaved,
}: EntityModalProps) {
  const [name, setName] = useState(editingEntity?.name ?? "");
  const [entityType, setEntityType] = useState<EntityType>(editingEntity?.entity_type ?? "big_bag");
  const [productLine, setProductLine] = useState<ProductLine>(
    editingEntity?.product_line ?? "bb_fertilizante"
  );
  const [volumeSourceId, setVolumeSourceId] = useState<string>(
    editingEntity?.volume_source_entity_id ?? ""
  );
  const [tracksUnits, setTracksUnits] = useState(editingEntity ? editingEntity.tracks_units : true);
  const [tracksInd, setTracksInd] = useState(
    editingEntity ? editingEntity.tracks_industrialization : true
  );
  const [indLabel, setIndLabel] = useState(
    editingEntity?.industrialization_label ?? "Industrialização de Big Bag"
  );
  const [pisRatePct, setPisRatePct] = useState(
    editingEntity ? String(Number((editingEntity.pis_cofins_rate * 100).toFixed(2))) : "9.25"
  );
  const [tracksRent, setTracksRent] = useState(editingEntity ? editingEntity.tracks_rent : false);
  const [tracksInvestment, setTracksInvestment] = useState(
    editingEntity ? editingEntity.tracks_investment : false
  );

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  if (!isOpen) return null;

  const handleTypePreset = (nextType: EntityType) => {
    setEntityType(nextType);
    if (editingEntity) return;

    if (nextType === "factory") {
      setProductLine("geral");
      setVolumeSourceId("");
      setTracksUnits(false);
      setTracksInd(false);
      setTracksRent(false);
      setTracksInvestment(true);
    } else if (nextType === "big_bag") {
      setProductLine("bb_fertilizante");
      setVolumeSourceId("");
      setTracksUnits(true);
      setTracksInd(true);
      setTracksRent(false);
      setTracksInvestment(false);
    } else {
      const factory02 = allEntities.find((e) => e.slug === "fabrica-02" || e.entity_type === "factory");
      setProductLine("logistica");
      setVolumeSourceId(factory02?.id ?? "");
      setTracksUnits(false);
      setTracksInd(false);
      setTracksRent(true);
      setTracksInvestment(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const parsedRate = Math.max(0, Math.min(100, Number(pisRatePct.replace(",", ".")) || 0)) / 100;

    const payload = {
      name: name.trim(),
      entity_type: entityType,
      product_line: productLine,
      volume_source_entity_id: volumeSourceId ? volumeSourceId : null,
      tracks_units: tracksUnits,
      tracks_industrialization: tracksInd,
      industrialization_label: indLabel.trim() || "Industrialização de Big Bag",
      pis_cofins_rate: parsedRate,
      tracks_rent: tracksRent,
      tracks_investment: tracksInvestment,
    };

    try {
      const url = editingEntity ? `/api/entities/${editingEntity.id}` : "/api/entities";
      const method = editingEntity ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as { entity?: EntityRecord; error?: string };
      if (!res.ok || !json.entity) {
        setError(json.error || "Não foi possível salvar a entidade.");
        return;
      }

      setSavedNotice(true);
      onSaved(json.entity, !editingEntity);
      setTimeout(() => {
        onClose();
      }, 450);
    } catch {
      setError("Erro de rede ao salvar entidade.");
    } finally {
      setLoading(false);
    }
  };

  const factories = allEntities.filter((e) => e.entity_type === "factory" && e.id !== editingEntity?.id);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={editingEntity ? "Editar Entidade" : "Nova Entidade"}
    >
      <div className="chrome-card w-full sm:max-w-xl rounded-t-2xl sm:rounded-2xl p-5 sm:p-6 bg-white max-h-[92vh] overflow-y-auto custom-scrollbar">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full glossy-pill-amber flex items-center justify-center shrink-0">
              <Building2 className="w-4 h-4 text-amber-950" />
            </div>
            <div>
              <h2 className="font-heading font-black text-base sm:text-lg text-slate-950">
                {editingEntity ? `Editar: ${editingEntity.name}` : "Adicionar Nova Entidade"}
              </h2>
              <p className="text-xs text-slate-600 font-semibold">
                Fábrica, parceiro de Big Bag ou centro de apoio/logística
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center text-slate-600 hover:bg-slate-100 cursor-pointer"
            aria-label="Fechar janela"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-700 mb-1.5">
              Nome da Entidade
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Fábrica 04, Parceiro Sul, Logística Filial"
              className="w-full text-base md:text-sm px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-950 font-semibold focus:outline-none focus:ring-2 focus:ring-sky-500 min-h-[44px]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-700 mb-1.5">
                Perfil Operacional
              </label>
              <select
                value={entityType}
                onChange={(e) => handleTypePreset(e.target.value as EntityType)}
                className="w-full text-base md:text-sm px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-950 font-bold focus:outline-none focus:ring-2 focus:ring-sky-500 min-h-[44px]"
              >
                <option value="big_bag">Terceiro / Big Bag</option>
                <option value="factory">Fábrica Principal (kg)</option>
                <option value="support">Apoio / Logística</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-700 mb-1.5">
                Linha / Agrupamento
              </label>
              <select
                value={productLine}
                onChange={(e) => setProductLine(e.target.value as ProductLine)}
                className="w-full text-base md:text-sm px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-950 font-bold focus:outline-none focus:ring-2 focus:ring-sky-500 min-h-[44px]"
              >
                <option value="bb_fertilizante">Big Bag Fertilizante</option>
                <option value="bb_especial">Big Bag Especial</option>
                <option value="bb_misto">Big Bag Misto (Especial + Fertilizante)</option>
                <option value="logistica">Logística (entra no Geral Logística)</option>
                <option value="clicheria">Clicheria / Apoio Técnico</option>
                <option value="geral">Fábrica Geral</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-700 mb-1.5">
              Origem do Volume (kg)
            </label>
            <select
              value={volumeSourceId}
              onChange={(e) => setVolumeSourceId(e.target.value)}
              className="w-full text-base md:text-sm px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-950 font-semibold focus:outline-none focus:ring-2 focus:ring-sky-500 min-h-[44px]"
            >
              <option value="">Volume próprio (digitado na própria entidade)</option>
              {factories.map((f) => (
                <option key={f.id} value={f.id}>
                  Herdar automaticamente de: {f.name}
                </option>
              ))}
            </select>
          </div>

          {/* Toggles de Métricas */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-3">
            <span className="text-xs font-black uppercase tracking-wider text-slate-700 block">
              Campos de Lançamento da Entidade
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs font-bold text-slate-900">
              <label className="flex items-center gap-2.5 min-h-[44px] px-3 rounded-lg bg-white border border-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={tracksUnits}
                  onChange={(e) => setTracksUnits(e.target.checked)}
                  className="w-4 h-4 accent-sky-600"
                />
                <span>Controla Unidades (R$/un)</span>
              </label>

              <label className="flex items-center gap-2.5 min-h-[44px] px-3 rounded-lg bg-white border border-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={tracksInd}
                  onChange={(e) => setTracksInd(e.target.checked)}
                  className="w-4 h-4 accent-sky-600"
                />
                <span>Industrialização + PIS/COFINS</span>
              </label>

              <label className="flex items-center gap-2.5 min-h-[44px] px-3 rounded-lg bg-white border border-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={tracksRent}
                  onChange={(e) => setTracksRent(e.target.checked)}
                  className="w-4 h-4 accent-sky-600"
                />
                <span>Separa Aluguéis (S/ Aluguéis)</span>
              </label>

              <label className="flex items-center gap-2.5 min-h-[44px] px-3 rounded-lg bg-white border border-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={tracksInvestment}
                  onChange={(e) => setTracksInvestment(e.target.checked)}
                  className="w-4 h-4 accent-sky-600"
                />
                <span>Investimento e Melhoria</span>
              </label>
            </div>

            {tracksInd && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Rótulo da Industrialização
                  </label>
                  <input
                    type="text"
                    value={indLabel}
                    onChange={(e) => setIndLabel(e.target.value)}
                    className="w-full text-base md:text-xs px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-950 font-semibold min-h-[44px]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    PIS/COFINS (%)
                  </label>
                  <input
                    type="text"
                    value={pisRatePct}
                    onChange={(e) => setPisRatePct(e.target.value)}
                    className="w-full text-base md:text-xs px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-950 font-semibold min-h-[44px]"
                  />
                </div>
              </div>
            )}
          </div>

          {error && (
            <div className="flex items-center gap-2 text-xs font-bold text-rose-800 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {savedNotice && (
            <div className="flex items-center gap-2 text-xs font-bold text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2.5">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Entidade salva com sucesso.</span>
            </div>
          )}

          <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="glossy-pill glossy-pill-white px-4 py-2.5 text-xs min-h-[44px] w-full sm:w-auto"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading}
              className="glossy-pill glossy-pill-blue px-5 py-2.5 text-xs min-h-[44px] w-full sm:w-auto"
            >
              {loading ? "Salvando..." : editingEntity ? "Salvar Alterações" : "Cadastrar Entidade"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
