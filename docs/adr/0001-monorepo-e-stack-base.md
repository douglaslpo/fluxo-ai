# ADR 0001 - Monorepo e stack base

## Status

Aceito

## Contexto

A plataforma precisa evoluir em modulos independentes (web cliente, admin, API, workers, integracao com Paperclip) mantendo governanca e velocidade de entrega.

## Decisao

- Adotar estrutura de monorepo.
- Web e admin em Next.js + TypeScript (App Router).
- Dominio de negocio, RAG e ingestao em Python (FastAPI + workers).
- Infra local via Docker Compose com PostgreSQL, Redis e MinIO.

## Consequencias

- Facilita compartilhamento de contratos e padroes.
- Permite escalar equipes por modulo.
- Exige disciplina de fronteiras entre apps e servicos.
