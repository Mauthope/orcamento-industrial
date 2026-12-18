import { ExecutiveGroupKey } from "@/types/executive-cards";

/**
 * Travas temporárias de edição nas telas executivas.
 * Altere para `true` quando precisar reexibir os botões de Editar e liberar gravações.
 */
export const RESUMO_EDITING_ENABLED = false;
export const JUSTIFICATIVA_EDITING_ENABLED = true;

/**
 * Grupos liberados excepcionalmente para edição na aba Justificativa
 * enquanto JUSTIFICATIVA_EDITING_ENABLED estiver `false`.
 */
export const JUSTIFICATIVA_ENABLED_GROUPS: readonly ExecutiveGroupKey[] = ["implamerica"];

export function canEditJustificativaGroup(groupKey: ExecutiveGroupKey): boolean {
  return JUSTIFICATIVA_EDITING_ENABLED || JUSTIFICATIVA_ENABLED_GROUPS.includes(groupKey);
}

/**
 * Grupos liberados excepcionalmente para edição no Resumo Diretoria
 * enquanto RESUMO_EDITING_ENABLED estiver `false`.
 * Vale apenas para os quadros de unidade: Consolidado Geral e consolidados de grupo seguem bloqueados.
 */
export const RESUMO_ENABLED_GROUPS: readonly ExecutiveGroupKey[] = ["curitiba"];

export function canEditResumoUnitGroup(groupKey: ExecutiveGroupKey): boolean {
  return RESUMO_EDITING_ENABLED || RESUMO_ENABLED_GROUPS.includes(groupKey);
}
