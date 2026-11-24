# Política de Privacidade e Conformidade (LGPD)

## 1. Tratamento de Dados
O sistema registra apenas identificadores funcionais de usuários internos (`username`, nome de exibição, perfil de acesso e hash criptográfico `scrypt` de senha) e dados operacionais/financeiros das entidades industriais configuradas pela organização.

## 2. Segurança e Isolamento
- Todas as consultas ao banco PostgreSQL (Supabase) ocorrem exclusivamente no servidor Next.js por meio de funções protegidas por segredo de servidor e Row Level Security (RLS).
- Sessões são protegidas por cookies `HttpOnly` assinados com HMAC-SHA256.
- Não há compartilhamento de dados com terceiros nem exposição de registros financeiros em código-fonte público.
