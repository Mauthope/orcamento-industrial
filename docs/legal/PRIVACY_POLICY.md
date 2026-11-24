# Política de Privacidade e Conformidade (LGPD)

## 1. Tratamento de Dados
O sistema registra apenas identificadores funcionais de usuários internos (`username`, nome de exibição, perfil de acesso e hash criptográfico `scrypt` de senha), registros de auditoria operacional com hash HMAC de origem e dados operacionais/financeiros das entidades industriais configuradas pela organização.

## 2. Segurança, Isolamento e Processamento Local de Projeções
- Todas as consultas ao banco PostgreSQL (Supabase) ocorrem exclusivamente no servidor Next.js por meio de funções protegidas por segredo de servidor e Row Level Security (RLS) restritivo.
- Sessões são protegidas por cookies `HttpOnly` assinados com HMAC-SHA256 e revogáveis no servidor.
- As projeções estatísticas, alertas `P10–P90` e simulações de covariáveis são processados integralmente dentro da própria aplicação em TypeScript, sem envio de séries financeiras ou segredos industriais para APIs externas de treinamento de terceiros (*Zero External Data Sharing*).
