-- =============================================================================
-- Fluxo AI — dados sinteticos para analise (BR, padaria / varejo alimentar ficticio)
-- Reexecutavel: DELETE do tenant `synthetic-marazul` (CASCADE) e recarga.
-- Sem PII real. Login sugerido: synthetic.owner@fluxo.seed (apos seed, use /v1/auth/login).
-- Opcional: se ja existir admin@demo.com, ganha membership neste tenant (analista).
-- =============================================================================
BEGIN;

DELETE FROM tenants WHERE slug = 'synthetic-marazul';

INSERT INTO users (email, full_name, is_platform_admin)
VALUES ('synthetic.owner@fluxo.seed', 'Proprietario Demo Sintetico', FALSE)
ON CONFLICT (email) DO UPDATE SET full_name = EXCLUDED.full_name;

WITH nu AS (
  SELECT id AS user_id FROM users WHERE email = 'synthetic.owner@fluxo.seed' LIMIT 1
),
nt AS (
  INSERT INTO tenants (slug, name)
  VALUES ('synthetic-marazul', 'Padaria Mar Azul Ltda (sintetico)')
  RETURNING id AS tenant_id
)
INSERT INTO memberships (tenant_id, user_id, role)
SELECT nt.tenant_id, nu.user_id, 'owner'::text FROM nt CROSS JOIN nu
ON CONFLICT (tenant_id, user_id) DO NOTHING;

INSERT INTO memberships (tenant_id, user_id, role)
SELECT t.id, u.id, 'analyst'::text
FROM tenants t
JOIN users u ON u.email = 'admin@demo.com'
WHERE t.slug = 'synthetic-marazul'
ON CONFLICT (tenant_id, user_id) DO NOTHING;

-- --- Livro de caixa (~75 dias ate hoje; horarios fixos UTC para ordenacao) ---
INSERT INTO cash_transactions (tenant_id, type, amount, category, occurred_at, description)
SELECT t.id, v.type, v.amount, v.category,
  (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') - (v.day_ago * interval '1 day')
    + (v.hour_min * interval '1 hour') + (v.min_min * interval '1 minute'),
  v.description
FROM tenants t
CROSS JOIN (VALUES
  ('inflow',  1840.50, 'vendas',        70, 10, 20, 'Venda cartao - sabado'),
  ('inflow',   920.00, 'vendas',        69, 14,  5, 'PIX clientes avulsos'),
  ('outflow',  450.00, 'insumos',       69, 16,  0, 'Fornecedor Farinha Norte - NF 10432'),
  ('outflow',  2100.00,'folha',         68,  9,  0, 'Folha de pagamento'),
  ('inflow',  2105.80, 'vendas',        66, 18, 30, 'Fechamento de caixa POS'),
  ('outflow',  380.75, 'servicos',      65, 11,  0, 'Energia eletrica - referencia mensal'),
  ('inflow',  1650.00, 'vendas',        63, 13, 15, 'Encomenda corporativa - lanches'),
  ('outflow',  890.20, 'insumos',       62,  8, 45, 'Laticinios e ovos - NF 8821'),
  ('inflow',  1422.30, 'vendas',        61, 19,  0, 'Venda cartao'),
  ('outflow',  120.00, 'impostos',      60, 10,  0, 'DAS Simples Nacional'),
  ('inflow',  1980.00, 'vendas',        58, 12,  0, 'Sabado - fluxo loja'),
  ('outflow',  650.00, 'manutencao',    56, 15, 30, 'Manutencao forno industrial'),
  ('inflow',  1105.40, 'vendas',        55, 17, 20, 'PIX'),
  ('outflow',  300.00, 'marketing',     54,  9,  0, 'Anuncio redes sociais'),
  ('inflow',  1755.90, 'vendas',        52, 18, 45, 'Venda cartao'),
  ('outflow',  520.00, 'insumos',       51,  7, 30, 'Acucar e fermento - NF 9912'),
  ('inflow',  2300.00, 'vendas',        49, 14,  0, 'Pedido festa - sinal'),
  ('outflow',  780.00, 'aluguel',       48,  8,  0, 'Aluguel ponto comercial'),
  ('inflow',  1540.00, 'vendas',        47, 19, 30, 'Fechamento POS'),
  ('outflow',  95.50, 'servicos',       46, 10,  0, 'Internet fibra'),
  ('inflow',  1890.00, 'vendas',        44, 11,  0, 'Sabado - alta temporada'),
  ('inflow',   640.00, 'outros',        43, 16,  0, 'Aluguel espaco curso confeitaria'),
  ('outflow',  410.00, 'insumos',       42,  8,  0, 'Embalagens e sacolas'),
  ('inflow',  1320.50, 'vendas',        40, 18,  0, 'Venda cartao'),
  ('outflow', 1500.00, 'folha',         39,  9,  0, 'Adiantamento salarial'),
  ('inflow',  1688.00, 'vendas',        37, 13, 30, 'PIX + dinheiro'),
  ('outflow',  275.00, 'impostos',      35, 10,  0, 'ISS retido - NF servico'),
  ('inflow',  2055.00, 'vendas',        33, 19,  0, 'Vendas feriado - kits doces'),
  ('outflow',  990.00, 'insumos',       32,  6,  0, 'Chocolate e coberturas - NF 12001'),
  ('inflow',  1180.00, 'vendas',        30, 17,  0, 'POS'),
  ('outflow',  430.00, 'servicos',      28, 11,  0, 'Contador - honorarios'),
  ('inflow',  1922.00, 'vendas',        26, 18, 30, 'Venda cartao'),
  ('outflow',  780.00, 'aluguel',       17,  8,  0, 'Aluguel ponto comercial'),
  ('inflow',  1455.00, 'vendas',        16, 12,  0, 'Sabado'),
  ('outflow',  560.00, 'insumos',       14,  7, 45, 'Manteiga e margarina'),
  ('inflow',  1780.00, 'vendas',        12, 19,  0, 'PIX'),
  ('outflow',  120.00, 'impostos',      11, 10,  0, 'DAS Simples Nacional'),
  ('inflow',  2100.00, 'vendas',         9, 15,  0, 'Sabado - encomendas doces'),
  ('outflow', 2200.00, 'insumos',        8,  8,  0, 'Compra leite em po - NF 13088'),
  ('inflow',   890.00, 'vendas',         7, 18,  0, 'POS'),
  ('outflow',  340.00, 'marketing',      6,  9,  0, 'Flyers e cartoes'),
  ('inflow',  1655.00, 'vendas',         3, 19, 30, 'Venda cartao'),
  ('outflow',  710.00, 'servicos',       2, 10,  0, 'Energia eletrica - competencia atual'),
  ('inflow',  2340.00, 'vendas',         1, 13,  0, 'Encomenda escola - lanche coletivo'),
  ('outflow', 2100.00, 'folha',          1,  9,  0, 'Folha de pagamento'),
  ('inflow',  1520.00, 'vendas',         0, 18,  0, 'Fechamento POS')
) AS v(type, amount, category, day_ago, hour_min, min_min, description)
WHERE t.slug = 'synthetic-marazul';

-- IDs de lancamentos para vincular titulos (subconsultas por descricao + tipo)
-- Recebiveis em aberto
INSERT INTO receivables (tenant_id, counterparty_name, description, amount, due_at, status)
SELECT t.id, 'Cafe Orion ME', 'Fornecimento salgados — NF pendente', 1850.00, NOW() + INTERVAL '5 days', 'open'
FROM tenants t WHERE t.slug = 'synthetic-marazul';

INSERT INTO receivables (tenant_id, counterparty_name, description, amount, due_at, status)
SELECT t.id, 'Escola Vila Verde', 'Lanches marco — 2a parcela', 980.50, NOW() + INTERVAL '12 days', 'open'
FROM tenants t WHERE t.slug = 'synthetic-marazul';

INSERT INTO receivables (tenant_id, counterparty_name, description, amount, due_at, status)
SELECT t.id, 'Maria Silva (PF)', 'Bolo aniversario — sinal restante', 320.00, NOW() + INTERVAL '2 days', 'open'
FROM tenants t WHERE t.slug = 'synthetic-marazul';

-- Recebivel liquidado (ligado a um inflow)
INSERT INTO receivables (tenant_id, counterparty_name, description, amount, due_at, status, cash_transaction_id)
SELECT t.id, 'Distribuidora Sul', 'Faturamento atacado (liquidado)', 2400.00, NOW() - INTERVAL '20 days', 'settled', x.id
FROM tenants t
JOIN LATERAL (
  SELECT id FROM cash_transactions
  WHERE tenant_id = t.id AND type = 'inflow' AND description LIKE 'Encomenda corporativa%'
  ORDER BY occurred_at DESC
  LIMIT 1
) x ON true
WHERE t.slug = 'synthetic-marazul';

-- A pagar em aberto
INSERT INTO payables (tenant_id, vendor_name, description, amount, due_at, status)
SELECT t.id, 'Farinha Norte Ltda', 'Insumos — NF 10450', 1120.00, NOW() + INTERVAL '7 days', 'open'
FROM tenants t WHERE t.slug = 'synthetic-marazul';

INSERT INTO payables (tenant_id, vendor_name, description, amount, due_at, status)
SELECT t.id, 'Prefeitura (ISS)', 'ISS referencia fevereiro', 180.00, NOW() + INTERVAL '4 days', 'open'
FROM tenants t WHERE t.slug = 'synthetic-marazul';

INSERT INTO payables (tenant_id, vendor_name, description, amount, due_at, status)
SELECT t.id, 'Distribuidora Bebidas Leste', 'Refrigerantes — NF 2201', 890.00, NOW() + INTERVAL '15 days', 'open'
FROM tenants t WHERE t.slug = 'synthetic-marazul';

-- Pago (saida de caixa)
INSERT INTO payables (tenant_id, vendor_name, description, amount, due_at, status, cash_transaction_id)
SELECT t.id, 'Imobiliaria Centro', 'Aluguel (pago)', 780.00, NOW() - INTERVAL '10 days', 'paid', x.id
FROM tenants t
JOIN LATERAL (
  SELECT id FROM cash_transactions
  WHERE tenant_id = t.id AND type = 'outflow' AND description LIKE 'Aluguel ponto%'
  ORDER BY occurred_at DESC
  LIMIT 1
) x ON true
WHERE t.slug = 'synthetic-marazul';

-- Documentos + chunks (RAG / assistente)
INSERT INTO documents (id, tenant_id, created_by_user_id, micro_area, file_name, storage_key, status)
SELECT
  '33333333-3333-4333-8333-333333333301'::uuid,
  t.id,
  u.id,
  'fluxo_de_caixa',
  'politica-aprovacao-pagamentos.md',
  'seed/synthetic/politica-aprovacao-pagamentos.md',
  'ready'
FROM tenants t
JOIN users u ON u.email = 'synthetic.owner@fluxo.seed'
WHERE t.slug = 'synthetic-marazul';

INSERT INTO ingestion_jobs (tenant_id, document_id, status, error_message, updated_at)
SELECT t.id, d.id, 'completed', NULL, NOW()
FROM tenants t
JOIN documents d ON d.tenant_id = t.id AND d.file_name = 'politica-aprovacao-pagamentos.md'
WHERE t.slug = 'synthetic-marazul';

INSERT INTO document_chunks (tenant_id, document_id, chunk_index, content)
SELECT d.tenant_id, d.id, 0,
'Politica interna — aprovacao de pagamentos (sintetico). Pagamentos acima de R$ 2.000 exigem dupla conferencia: gerente financeiro e um segundo gestor. Fornecedores novos: cadastro completo e primeiro pagamento via TED apos entrega confirmada. Prioridade de caixa: folha, insumos criticos (farinha, leite), aluguel, demais fornecedores. Em aperto de liquidez, negociar alongamento com fornecedores nao criticos antes de atrasar folha.'
FROM documents d
JOIN tenants t ON t.id = d.tenant_id
WHERE t.slug = 'synthetic-marazul' AND d.file_name = 'politica-aprovacao-pagamentos.md';

INSERT INTO document_chunks (tenant_id, document_id, chunk_index, content)
SELECT d.tenant_id, d.id, 1,
'Conciliacao bancaria: todas as linhas PIX e cartao devem ser conferidas semanalmente. Divergencias acima de R$ 50 ou 1% do valor, abrir ticket interno. Categorias padrao de despesa: insumos, folha, aluguel, servicos (agua, luz, internet), impostos, marketing, manutencao.'
FROM documents d
JOIN tenants t ON t.id = d.tenant_id
WHERE t.slug = 'synthetic-marazul' AND d.file_name = 'politica-aprovacao-pagamentos.md';

INSERT INTO documents (id, tenant_id, created_by_user_id, micro_area, file_name, storage_key, status)
SELECT
  '33333333-3333-4333-8333-333333333302'::uuid,
  t.id,
  u.id,
  'fluxo_de_caixa',
  'sazonalidade-vendas-padaria.md',
  'seed/synthetic/sazonalidade-vendas-padaria.md',
  'ready'
FROM tenants t
JOIN users u ON u.email = 'synthetic.owner@fluxo.seed'
WHERE t.slug = 'synthetic-marazul';

INSERT INTO ingestion_jobs (tenant_id, document_id, status, updated_at)
SELECT t.id, d.id, 'completed', NOW()
FROM tenants t
JOIN documents d ON d.tenant_id = t.id AND d.file_name = 'sazonalidade-vendas-padaria.md'
WHERE t.slug = 'synthetic-marazul';

INSERT INTO document_chunks (tenant_id, document_id, chunk_index, content)
SELECT d.tenant_id, d.id, 0,
'Historico interno resumido (sintetico): sabados costumam representar 35-42% da semana em vendas. Meses com feriados prolongados ou Pascoa elevam demanda por ovos de chocolate e kits. Chuvas fortes reduzem fluxo a pe em cerca de 15%. Manter estoque minimo de farinha para 14 dias em alta temporada.'
FROM documents d
JOIN tenants t ON t.id = d.tenant_id
WHERE t.slug = 'synthetic-marazul' AND d.file_name = 'sazonalidade-vendas-padaria.md';

-- Conciliacao: linhas de extrato
INSERT INTO bank_reconciliation_lines (tenant_id, label, amount, posted_at, external_id, status)
SELECT t.id, 'PIX RECEBIDO - ORION CAFE', 1850.00, NOW() - INTERVAL '1 day', 'EXT-PIX-001', 'pending'
FROM tenants t WHERE t.slug = 'synthetic-marazul';

INSERT INTO bank_reconciliation_lines (tenant_id, label, amount, posted_at, external_id, status)
SELECT t.id, 'CARTAO REDE *1234', 1422.30, NOW() - INTERVAL '2 days', 'EXT-CARD-002', 'pending'
FROM tenants t WHERE t.slug = 'synthetic-marazul';

INSERT INTO bank_reconciliation_lines (tenant_id, label, amount, posted_at, external_id, status, cash_transaction_id)
SELECT t.id, 'DEBITO AUTOMATICO ENERGIA', -380.75, NOW() - INTERVAL '6 days', 'EXT-DEB-003', 'matched', x.id
FROM tenants t
JOIN LATERAL (
  SELECT id FROM cash_transactions
  WHERE tenant_id = t.id AND type = 'outflow' AND description LIKE 'Energia eletrica%'
  ORDER BY occurred_at DESC
  LIMIT 1
) x ON true
WHERE t.slug = 'synthetic-marazul';

-- Cenario de projecao persistido (snapshot alinhado ao JSON da API)
INSERT INTO cash_forecasts (tenant_id, created_by_user_id, title, horizon_days, notes, snapshot)
SELECT
  t.id,
  u.id,
  'Base marco (sintetico)',
  30,
  'Cenario gerado pelo seed para testes de UI e copiloto.',
  jsonb_build_object(
    'tenant_id', t.id::text,
    'horizon_days', 30,
    'cashbook_net_balance', 12500.50,
    'open_receivables_total', 3150.50,
    'open_payables_total', 2190.00,
    'indicative_net_with_horizon', 14200.00,
    'seed', true,
    'note', 'Valores ilustrativos — recalcule via GET /cash-projection na API'
  )
FROM tenants t
JOIN users u ON u.email = 'synthetic.owner@fluxo.seed'
WHERE t.slug = 'synthetic-marazul';

-- Tickets de suporte (tenant)
INSERT INTO tickets (tenant_id, created_by_user_id, title, description, status, priority)
SELECT
  t.id,
  u.id,
  'Duvida categorizacao PIX',
  'Cliente pediu recibo com CNPJ em nome errado — como ajustar no proximo lancamento?',
  'open',
  'normal'
FROM tenants t
JOIN users u ON u.email = 'synthetic.owner@fluxo.seed'
WHERE t.slug = 'synthetic-marazul';

INSERT INTO tickets (tenant_id, created_by_user_id, title, description, status, priority)
SELECT
  t.id,
  u.id,
  'Conciliacao — duplicidade',
  'Mesmo valor apareceu duas vezes no extrato; preciso de orientacao para dismiss ou match.',
  'in_progress',
  'high'
FROM tenants t
JOIN users u ON u.email = 'synthetic.owner@fluxo.seed'
WHERE t.slug = 'synthetic-marazul';

-- Tarefas de agente (historico ficticio)
INSERT INTO agent_tasks (tenant_id, agent_key, task_type, payload, requested_by_user_id, status)
SELECT t.id, 'treasury-ai-copilot', 'cashflow_realized_ai_review',
  '{"source":"seed","playbookPresetKey":"cashflow-realized-ai"}'::jsonb, u.id, 'completed'
FROM tenants t
JOIN users u ON u.email = 'synthetic.owner@fluxo.seed'
WHERE t.slug = 'synthetic-marazul';

INSERT INTO agent_tasks (tenant_id, agent_key, task_type, payload, requested_by_user_id, status)
SELECT t.id, 'cashflow-supervisor', 'liquidity_forecast_review',
  '{"source":"seed"}'::jsonb, u.id, 'queued'
FROM tenants t
JOIN users u ON u.email = 'synthetic.owner@fluxo.seed'
WHERE t.slug = 'synthetic-marazul';

INSERT INTO agent_runs (tenant_id, agent_task_id, status, output, cost_usd)
SELECT t.id, at.id, 'completed',
  '{"summary":"Analise sintetica — caixa dentro do esperado para o periodo.","seed":true}'::jsonb,
  0.0120
FROM tenants t
JOIN agent_tasks at ON at.tenant_id = t.id AND at.task_type = 'cashflow_realized_ai_review'
WHERE t.slug = 'synthetic-marazul';

-- Provedor LLM sugerido (tenant)
INSERT INTO llm_providers (tenant_id, provider_key, model, is_active, priority, config)
SELECT t.id, 'openai', 'gpt-4o-mini', TRUE, 10, '{}'::jsonb
FROM tenants t
WHERE t.slug = 'synthetic-marazul'
ON CONFLICT (tenant_id, provider_key, model) DO UPDATE SET is_active = TRUE, priority = EXCLUDED.priority;

COMMIT;
