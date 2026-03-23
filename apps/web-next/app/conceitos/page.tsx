import type { Metadata } from "next";
import Link from "next/link";

import { Card } from "../../components/ui/card";

export const metadata: Metadata = {
  title: "Entenda o fluxo de caixa | Fluxo",
  description:
    "Fluxo de caixa realizado e projetado, papel da IA e como usar o Fluxo AI no seu negócio.",
};

export default function ConceitosFluxoPage() {
  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50">
      <header className="border-b border-slate-200 bg-white/95 shadow-sm">
        <div className="mx-auto max-w-3xl px-4 py-8 lg:px-8">
          <nav className="mb-4">
            <Link href="/" className="text-sm font-semibold text-brand-700 underline-offset-2 hover:underline">
              ← Voltar ao aplicativo
            </Link>
          </nav>
          <p className="text-xs font-bold uppercase tracking-widest text-brand-600">Para você e sua equipe</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
            Fluxo de caixa: o que já passou e o que vem aí
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-600">
            O <strong className="text-slate-800">Fluxo AI</strong> ajuda a ver o dinheiro com clareza: o que{" "}
            <strong className="text-slate-800">já aconteceu</strong> no caixa e uma <strong className="text-slate-800">leitura do futuro próximo</strong>{" "}
            com base nos seus títulos e movimentos. A inteligência artificial entra para <strong className="text-slate-800">reduzir trabalho repetitivo</strong>{" "}
            e apoiar decisões — com seus dados organizados por empresa.
          </p>
        </div>
      </header>

      <div className="mx-auto max-w-3xl space-y-8 px-4 py-10 lg:px-8">
        <Card
          title="1. Fluxo de caixa realizado (o passado)"
          description="Tudo o que já entrou e saiu — a base da verdade financeira do dia a dia."
        >
          <ul className="list-inside list-disc space-y-2 text-sm leading-relaxed text-slate-700">
            <li>
              <strong className="text-slate-900">O que é:</strong> vendas recebidas, pagamentos a fornecedores, salários, impostos e outras movimentações
              já confirmadas.
            </li>
            <li>
              <strong className="text-slate-900">No Fluxo AI:</strong> você registra e consulta o <strong>livro de caixa</strong>, os{" "}
              <strong>títulos a receber e a pagar</strong>, e pode <strong>conferir o extrato do banco</strong> com o livro (conciliação).
            </li>
            <li>
              <strong className="text-slate-900">Papel da IA:</strong> caminho para <strong>automatizar a conciliação</strong> e sugerir padrões
              (categorias, correspondências), sempre com possibilidade de revisão humana — especialmente no começo.
            </li>
            <li>
              <strong className="text-slate-900">Tela dedicada:</strong>{" "}
              <Link href="/fluxo-real-ia" className="font-semibold text-brand-700 underline-offset-2 hover:underline">
                Caixa realizado com copiloto (IA)
              </Link>{" "}
              — dados do livro de caixa + busca em documentos + preparação de tarefa para automação externa.
            </li>
          </ul>
        </Card>

        <Card
          title="2. Fluxo de caixa projetado (a frente)"
          description="Uma estimativa do saldo nos próximos dias ou semanas — para antecipar apertos ou sobras."
        >
          <ul className="list-inside list-disc space-y-2 text-sm leading-relaxed text-slate-700">
            <li>
              <strong className="text-slate-900">O que entra na conta:</strong> parcelas a receber e a pagar no horizonte que você escolher, mais o que
              já está no caixa.
            </li>
            <li>
              <strong className="text-slate-900">No Fluxo AI:</strong> a tela de <strong>visão de caixa</strong> cruza essas informações; você também pode{" "}
              <strong>salvar cenários</strong> para comparar situações (quando seu ambiente estiver com as migrações necessárias).
            </li>
            <li>
              <strong className="text-slate-900">Papel da IA (evolução):</strong> a partir de histórico suficiente <strong>da sua empresa</strong>, é possível
              enriquecer projeções (sazonalidade, atraso típico de clientes, simulações do tipo &quot;e se…?&quot;). O motor atual prioriza{" "}
              <strong>transparência</strong>: previsão baseada nos dados que você cadastrou.
            </li>
            <li>
              <strong className="text-slate-900">Tela dedicada:</strong>{" "}
              <Link href="/fluxo-projetado-ia" className="font-semibold text-brand-700 underline-offset-2 hover:underline">
                Fluxo projetado com copiloto (IA)
              </Link>{" "}
              — projeção e cenários + contexto documental + handoff para agente de tesouraria.
            </li>
          </ul>
        </Card>

        <Card title="Tradicional × com apoio de dados e IA" description="Comparativo simples — sem prometer milagre.">
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">Aspecto</th>
                  <th className="px-3 py-2.5">Planilha / manual</th>
                  <th className="px-3 py-2.5">Direção Fluxo AI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                <tr>
                  <td className="px-3 py-2.5 font-medium text-slate-900">Foco</td>
                  <td className="px-3 py-2.5">Registrar o passado</td>
                  <td className="px-3 py-2.5">Passado + antecipar com projeção</td>
                </tr>
                <tr>
                  <td className="px-3 py-2.5 font-medium text-slate-900">Atualização</td>
                  <td className="px-3 py-2.5">Manual</td>
                  <td className="px-3 py-2.5">Centralizada na API; integrações ERP/banco conforme roadmap</td>
                </tr>
                <tr>
                  <td className="px-3 py-2.5 font-medium text-slate-900">Confiabilidade</td>
                  <td className="px-3 py-2.5">Depende de quem digita</td>
                  <td className="px-3 py-2.5">Regras claras + auditoria; IA apoia, não substitui regras do negócio</td>
                </tr>
                <tr>
                  <td className="px-3 py-2.5 font-medium text-slate-900">Cenários</td>
                  <td className="px-3 py-2.5">Trabalhoso</td>
                  <td className="px-3 py-2.5">Snapshots de projeção hoje; simulações mais ricas amanhã</td>
                </tr>
              </tbody>
            </table>
          </div>
        </Card>

        <Card title="Exemplos do dia a dia" description="Como a IA e os dados trabalham juntos — sem jargão desnecessário.">
          <ol className="list-decimal space-y-4 pl-5 text-sm leading-relaxed text-slate-700">
            <li>
              <strong className="text-slate-900">Atraso de pagamento:</strong> com histórico, o sistema pode, no futuro, sugerir quando a entrada de um
              cliente tende a cair na conta — hoje você acompanha pelos <strong>títulos</strong> e pela <strong>projeção</strong>.
            </li>
            <li>
              <strong className="text-slate-900">Compra grande (&quot;e se parcelar?&quot;):</strong> comparar cenários salvos de projeção mostra o impacto no
              saldo ao longo do tempo.
            </li>
            <li>
              <strong className="text-slate-900">Muitas linhas parecidas no extrato:</strong> a conciliação e regras por descrição reduzem o trabalho de
              classificar uma a uma; a IA pode acelerar sugestões com sua validação.
            </li>
            <li>
              <strong className="text-slate-900">Sazonalidade:</strong> com meses de dados consistentes, relatórios e projeções revelam meses mais fortes ou
              custos que &quot;vazam&quot; de um mês para o outro (ex.: comissões).
            </li>
          </ol>
        </Card>

        <Card title="Como começar no Fluxo AI" description="Passos práticos na plataforma.">
          <ol className="list-decimal space-y-2 pl-5 text-sm leading-relaxed text-slate-700">
            <li>
              Na página <Link href="/entrada" className="font-semibold text-brand-700 underline-offset-2 hover:underline">Conta e empresa</Link>, entre e, se precisar, registre
              sua empresa.
            </li>
            <li>Alimente o <strong>caixa</strong> e os <strong>títulos</strong> com o que já é realidade no seu negócio.</li>
            <li>Abra a <strong>visão dos próximos dias</strong> para ver o saldo indicativo.</li>
            <li>Quando tiver extrato em arquivo, use a <strong>conciliação com o banco</strong> (seção avançada na home).</li>
            <li>Use o <strong>assistente</strong> para buscar informações em documentos e preparar tarefas de automação, se fizer sentido para você.</li>
          </ol>
          <p className="mt-4 text-xs text-slate-500">
            Documentação detalhada para produto e integrações fica no repositório em{" "}
            <code className="rounded bg-slate-100 px-1 font-mono">docs/fluxo-de-caixa/</code>.
          </p>
        </Card>
      </div>
    </div>
  );
}
