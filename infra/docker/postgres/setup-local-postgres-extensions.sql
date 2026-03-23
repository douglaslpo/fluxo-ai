-- Instalar extensoes que exigem superuser (ou privilegios elevados).
-- Executar ligado como postgres (ou outro superuser) NA base fluxoai.
-- Idempotente: migracoes 001 e 007 usam IF NOT EXISTS; com extensoes ja aqui,
-- o utilizador fluxoai aplica o resto sem erro.

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- PostgreSQL 15+: revogou-se CREATE em public para roles anonimos; mesmo o dono da BD
-- precisa de GRANT explicito em alguns casos (BD antiga com owner postgres, etc.).
GRANT USAGE, CREATE ON SCHEMA public TO fluxoai;

-- Tabelas/sequencias que fluxoai criar nas migracoes
ALTER DEFAULT PRIVILEGES FOR ROLE fluxoai IN SCHEMA public GRANT ALL ON TABLES TO fluxoai;
ALTER DEFAULT PRIVILEGES FOR ROLE fluxoai IN SCHEMA public GRANT ALL ON SEQUENCES TO fluxoai;

-- Objetos criados pelo superuser nesta sessao (se aplicavel)
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO fluxoai;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO fluxoai;
