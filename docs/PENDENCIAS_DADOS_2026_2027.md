# Checklist de Pendências de Dados — Orçamento Industrial (2026/2027)

Este documento reúne todas as informações faltantes ou pontos de atenção identificados na reconciliação entre o **Power BI (Painel Rafitec)** e o sistema, para facilitar o levantamento futuro junto à controladoria/PCP.

> **Status atual no sistema:** todos os valores disponíveis no Power BI foram importados e reconciliados com precisão de até `0,0003%`. Os campos listados abaixo estão **temporariamente anulados (`-` / `0`)** para evitar qualquer distorção nos indicadores exibidos.

---

## 1. Prioridade Alta — Dados Faltantes para o Ciclo 2027

- [x] **Fábrica Implamerica (`historico/orcamento_2027/implamerica.xlsx`):** importada (`R$ 29.702.981,24` com depreciação | `R$ 25.627.561,76` sem depreciação, `12.498.744 kg` desconsiderando volume da Recuperadora, `R$ 2,38/kg` c/ dep. | `R$ 2,05/kg` s/ dep., Depreciação `R$ 4.075.419,48`, Aluguéis `R$ 406.602,00`).
- [ ] **Depreciação de 2026 (`data.csv`) — Homogeneidade Com vs Sem Depreciação:**
  - **Ponto de atenção:** a exportação atual do Power BI (`data.csv`) traz apenas o gasto total (`GASTOS RAFITEC`) sem quebrar a conta de `Depreciação` (`320113003`). Nas planilhas de 2027 (`implamerica.xlsx`), a depreciação vem separada (`R$ 4.075.419,48`), permitindo alternar entre **Custo Total** e **Sem Depreciação**.
  - **O que buscar:** extrair a coluna de Depreciação mensal de 2026 por entidade para que o filtro **Sem Depreciação** compare 2027 vs 2026 na mesma base (*maçã com maçã*).
- [ ] **Demais 15 entidades — Orçamento 2027 (Gastos `R$`, Produção `kg` e/ou Custo Funcionário):**
  - **O que falta:** planilhas oficiais de `01/2027` a `12/2027` para as demais 15 entidades (atualmente exibidas como projeção estatística em violeta sobre 2026).
  - **Onde entrar:** salvar os `.xlsx` na pasta `historico/orcamento_2027/` e rodar [import-2027-folder.ts](file:///c:/temp/Adilso%20orçamento/scripts/import-2027-folder.ts).

---

## 2. Prioridade Média — Produção (`kg`) de 2026 com Meses em Branco

- [ ] **Fábrica Agro — Produção `01/2026` a `06/2026` (Orçado e Realizado):**
  - **Situação atual:** vieram `(Em branco)` no Power BI, embora existam gastos reais lançados no 1º Semestre (`R$ 3.481.038,74`).
  - **Como está tratado hoje:** `volume_kg` anulado (`0`) de Jan–Jun; preenchido de Jul–Out (realizado) + Nov–Dez (média projetada de Jul–Out). No cálculo de `R$/kg` anual, os meses sem produção são desconsiderados para não dobrar artificialmente o custo/kg.
  - **O que buscar:** produção real (e orçada) em `kg` da Fábrica Agro de Jan a Jun/2026.

- [x] **Fábrica Implamerica (Manaus) — Produção `01/2026` a `12/2026`:**
  - **Situação atual:** ciclo de 12 meses completado com a tabela gerencial fornecida (`Jan–Abr` realizados, `Mai–Jul` estimados em `705.000 kg/mês`, `Ago–Out` realizados e `Nov–Dez` projetados no patamar run-rate de Outubro `1.005.664 kg/mês`), fechando em **`9.764.063 kg`** (100% alinhado à referência executiva).
  - **Atenção:** substituir as estimativas de `Mai–Jul` (`705.000 kg`) e `Nov–Dez` (`1.005.664 kg`) assim que o apontamento definitivo do ERP/BI for consolidado.

- [ ] **Fábrica Big Bag Paraná — Produção `2026` completa:**
  - **Situação atual:** possui gastos realizados a partir de `06/2026` (`R$ 745.740,88` de Jun–Out), mas não veio na planilha de produção/custo tonelada.
  - **O que buscar:** produção em `kg` (e unidades, se aplicável) de Jun a Out/2026 (e orçado 2027).

- [ ] **Piraquara — Produção `2026` completa:**
  - **Situação atual:** possui gastos realizados a partir de `07/2026` (`R$ 468.767,97` de Jul–Out), mas não veio na planilha de produção/custo tonelada.
  - **O que buscar:** produção em `kg` (ou confirmação se é centro de apoio sem produção própria) de Jul a Out/2026.

- [ ] **Gerais das Fábricas — Definição de Indicador (`kg` ou `Custo Funcionário`):**
  - **Situação atual:** possui gastos reais em todos os 10 meses (`R$ 3.745.130,19`), mas não veio na planilha de produção nem na de custo funcionário.
  - **O que buscar:** confirmar se acompanha o volume consolidado das fábricas, se usa `Custo Funcionário` ou se fica apenas com `ORÇAMENTO (R$)`.

- [ ] **Fábrica Peps (`17ª entidade do filtro do Power BI`):**
  - **Situação atual:** constava no filtro do relatório de gastos, porém sem nenhum lançamento financeiro ou de produção em 2026.
  - **O que buscar:** confirmar se terá orçamento previsto para 2027; caso positivo, cadastrar a entidade pela tela `/orcamento`.

---

## 3. Prioridade Baixa — Divergências/Lacunas Apenas no Orçado 2026 (Referência Secundária)

- [ ] **Terceiros — Produção Orçada `01/2026` a `06/2026`:**
  - **Situação atual:** no **Realizado**, os volumes estão normais (`~330 t/mês`, `~R$ 3,50/kg`). Porém no **Orçado de Jan–Jun**, veio uma produção muito baixa (`9.750` a `14.300 kg`, gerando `R$ 94.024,67/t`), enquanto de Jul–Dez é `~327.000 kg/mês`.
  - **Impacto:** afeta apenas a referência `Orç. 2026` no 1º Semestre; **não afeta** o Realizado 2026 nem o comparativo `2027 vs 2026`.
  - **O que buscar:** verificar com a controladoria se o orçado de Jan–Jun de Terceiros foi lançado em outra unidade (ex.: milheiros/unidades em vez de `kg`).

- [ ] **Fábrica Grama Curitiba — Produção Orçada `01/2026` a `06/2026`:**
  - **Situação atual:** o **Realizado** está 100% completo (`Jan–Out`), mas o **Orçado** de Jan–Jun veio `(Em branco)` (apenas Jul–Dez orçado foi preenchido).
  - **O que buscar:** produção orçada original de Jan–Jun/2026, caso queira completar o histórico de referência `Orç. 2026`.

- [ ] **Comitê Lean — Custo Funcionário Orçado `11/2026` e `12/2026`:**
  - **Situação atual:** veio o Custo Funcionário Orçado apenas de `01/2026` a `10/2026` (sem Nov e Dez orçados na exportação).
  - **O que buscar:** Custo Funcionário orçado de Nov e Dez/2026 (opcional; o realizado + projetado já está fechado nos 12 meses).

---

## 4. Fechamento Definitivo de 2026 (Quando Encerrarem Novembro e Dezembro)

- [ ] **Realizado oficial de `11/2026` e `12/2026` (Gastos, Produção `kg` e Custo Funcionário):**
  - **Situação atual:** marcados com selo **Projetado (Violeta)** usando a média dos meses ativos de Jan–Out/2026 (inclusive substituindo o lançamento parcial de `R$ 919.499,99` que já havia entrado em `11/2026` para Manaus).
  - **Quando fechar o ano:** substituir Nov e Dez pelos valores definitivos e alterar o status de `PROJETADO` para `REALIZADO`.

- [ ] **Anomalia pontual em `PCP/Clicheria` (`01/2026-REALIZADO`):**
  - **Observação:** o Custo Funcionário realizado em Jan/2026 veio `R$ 957,50` (enquanto Fev–Out ficam entre `R$ 5.913` e `R$ 10.435`). Foi mantido fiel ao Power BI; vale checar se houve rateio/férias/ajuste de headcount em Janeiro.
