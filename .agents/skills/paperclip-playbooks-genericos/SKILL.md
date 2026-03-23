---
name: paperclip-playbooks-genericos
description: Cria e opera playbooks genéricos por tenant para qualquer setor/mercado. Use quando definir presets, ativar/desativar playbooks e disparar tarefas rápidas sem hardcode de nicho.
---

# Playbooks Genéricos para Paperclip

## Objetivo

Operar playbooks como configuração reutilizável, mantendo o core multi-setor.

## Endpoints base

- `PUT /v1/tenants/{tenant_id}/playbooks`
- `PATCH /v1/tenants/{tenant_id}/playbooks/{playbook_id}`
- `GET /v1/tenants/{tenant_id}/playbooks`
- `GET /v1/playbook-presets`
- `POST /v1/tenants/{tenant_id}/playbooks/from-preset/{preset_key}`
- `POST /v1/tenants/{tenant_id}/playbooks/{playbook_id}/run`

## Regras de modelagem

- Sempre permitir `sector` e `market_segment` opcionais.
- `agent_key` e `task_type` devem ser agnósticos e orientados a capacidade.
- `payload_template` deve conter parâmetros, não texto fixo de nicho.

## Operação recomendada

1. Criar playbook via preset.
2. Ajustar `micro_area` e `retrieval_query` por tenant.
3. Validar provider recomendado/fallback.
4. Executar playbook e monitorar runs/custos.
5. Desativar playbooks obsoletos.

## Padrão de custos

- Dashboards e KPIs em `R$`.
- Comparativos técnicos podem manter `USD` como campo auxiliar.
