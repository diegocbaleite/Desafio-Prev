import { ExternalLink } from "lucide-react";
import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { TituloPainel } from "@/components/layout";
import { Alerta, Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { numero } from "@/lib/utils";
import { COR, GraficoCard, TabelaSimples, dica, eixo } from "@/pages/painel-gestao";

// Dados públicos extraídos dos documentos da página "Gestão Atuarial" do portal MTPrev
// (https://www.mtprev.mt.gov.br/gestao-autuarial). Valores fixos: atualizar a cada nova Avaliação Atuarial.
// Fontes: Relatório de Gestão Atuarial 2026 (28/04/2026), Avaliação Atuarial 2026 – Militares,
// "Atuária em Números" (quantitativos com data-base 09/2025) e Resultados da Avaliação Atuarial 2026.

const BI = 1e9;
const bi = (v: number, casas = 2) => `R$ ${numero(v / BI, casas)} bi`;
const variacao = (atual: number, anterior: number) => (atual - anterior) / anterior;
const pctFmt = (v: number) => `${v > 0 ? "+" : ""}${numero(v * 100, 1)}%`;

/** Cor fixa por plano (segue a entidade, não a posição). */
const COR_PLANO = { financeiro: COR.laranja, militares: COR.azul, previdenciario: COR.verde };

/** Déficit técnico atuarial por plano — Avaliação Atuarial 2026 (data focal 31/12/2025). */
const DEFICIT_2026 = [
  { chave: "financeiro", nome: "Plano Financeiro", valor: 34_971_618_421.24, cor: COR_PLANO.financeiro },
  { chave: "militares", nome: "Militares (SPSM)", valor: 22_077_597_514.87, cor: COR_PLANO.militares },
  { chave: "previdenciario", nome: "Plano Previdenciário", valor: 1_326_671_400.01, cor: COR_PLANO.previdenciario },
];
const DEFICIT_TOTAL = DEFICIT_2026.reduce((a, d) => a + d.valor, 0);

/** Evolução por Avaliação Atuarial (Quadros 13 e 16 do Relatório de Gestão Atuarial 2026). */
const AA_2024 = { ano: "AA 2024", ativo_prev: 902_253_300.97, deficit_prev: 1_573_220_105.27, ativo_fin: 540_351_871.29, deficit_fin: 29_587_414_334.53 };
const AA_2025 = { ano: "AA 2025", ativo_prev: 1_527_819_479.44, deficit_prev: 1_709_857_030.82, ativo_fin: 465_211_150.66, deficit_fin: 35_869_464_922.0 };
const AA_2026 = { ano: "AA 2026", ativo_prev: 2_321_922_330.53, deficit_prev: 1_326_671_400.01, ativo_fin: 389_481_733.73, deficit_fin: 34_971_618_421.24 };
const EVOLUCAO = [AA_2024, AA_2025, AA_2026];

/** Massa segurada em 09/2025 (base cadastral da AA 2026). */
const comTotais = (m: { plano: string; ativos: number; aposentados: number; pensionistas: number }) => ({
  ...m,
  total: m.ativos + m.aposentados + m.pensionistas,
  razao: m.ativos / (m.aposentados + m.pensionistas),
});
const MASSA_PREV = comTotais({ plano: "Previdenciário", ativos: 13_719, aposentados: 3_639, pensionistas: 1_691 });
const MASSA_FIN = comTotais({ plano: "Financeiro", ativos: 27_832, aposentados: 22_382, pensionistas: 4_723 });
const MASSA_MIL = comTotais({ plano: "Militares", ativos: 8_645, aposentados: 4_122, pensionistas: 1_663 });
const MASSA = [MASSA_PREV, MASSA_FIN, MASSA_MIL];

/** Servidores ativos por idade de aposentadoria projetada e sexo — "Atuária em Números" (base 09/2025). */
const FAIXAS = ["Até 50", "51 a 55", "56 a 60", "61 a 65", "66 a 75", "Acima de 75"];
interface Piramide { nome: string; rotulo: string; masculino: number[]; feminino: number[] }
const PIRAMIDE_PLANOS: Record<string, Piramide> = {
  financeiro: { nome: "Plano Financeiro", rotulo: "Financeiro", masculino: [0, 0, 4_555, 6_410, 924, 14], feminino: [0, 0, 5_573, 9_508, 844, 4] },
  previdenciario: { nome: "Plano Previdenciário", rotulo: "Previdenciário", masculino: [0, 0, 2_660, 3_100, 148, 1], feminino: [0, 0, 3_391, 4_298, 121, 0] },
  militares: { nome: "Militares", rotulo: "Militares", masculino: [35, 2_987, 4_209, 420, 118, 0], feminino: [4, 322, 392, 121, 37, 0] },
};
const somaFaixas = (sexo: "masculino" | "feminino") =>
  FAIXAS.map((_, i) => Object.values(PIRAMIDE_PLANOS).reduce((a, p) => a + (p[sexo][i] ?? 0), 0));
const PIRAMIDE_TODOS: Piramide = { nome: "Todos os servidores", rotulo: "Todos", masculino: somaFaixas("masculino"), feminino: somaFaixas("feminino") };
const APOSENTADORIA_PROJETADA: Record<string, Piramide> = { todos: PIRAMIDE_TODOS, ...PIRAMIDE_PLANOS };
const COR_SEXO = { masculino: "#2E9BD6", feminino: "#E0408A" };

function PiramideAposentadoria() {
  const [plano, setPlano] = useState("todos");
  const d = APOSENTADORIA_PROJETADA[plano] ?? PIRAMIDE_TODOS;
  // Masculino à esquerda (valores negativos só para o desenho); rótulos e dicas mostram o valor absoluto.
  const dados = FAIXAS.map((faixa, i) => ({ faixa, masculino: -(d.masculino[i] ?? 0), feminino: d.feminino[i] ?? 0 }));
  const maximo = Math.max(...d.masculino, ...d.feminino);
  const limite = Math.ceil(maximo / 2000) * 2000 || 1000;
  const total = d.masculino.reduce((a, v) => a + v, 0) + d.feminino.reduce((a, v) => a + v, 0);
  const ate60 = [0, 1, 2].reduce((a, i) => a + (d.masculino[i] ?? 0) + (d.feminino[i] ?? 0), 0);
  const [verTabela, setVerTabela] = useState(false);
  return (
    <Card className="lg:col-span-2">
      <CardHeader className="flex-row flex-wrap items-start justify-between gap-2">
        <div>
          <CardTitle className="text-base">Servidores ativos por idade de aposentadoria projetada</CardTitle>
          <CardDescription>
            {d.nome}: {numero(total)} ativos, dos quais {numero(ate60)} ({numero((ate60 / total) * 100, 1)}%) devem se aposentar até os 60 anos
          </CardDescription>
        </div>
        <div className="flex flex-wrap gap-1" role="group" aria-label="Plano">
          {Object.entries(APOSENTADORIA_PROJETADA).map(([k, v]) => (
            <Button key={k} tamanho="p" variante={plano === k ? "primario" : "contorno"} aria-pressed={plano === k} onClick={() => setPlano(k)}>{v.rotulo}</Button>
          ))}
          <Button variante="fantasma" tamanho="p" onClick={() => setVerTabela(!verTabela)} aria-pressed={verTabela}>{verTabela ? "Ver gráfico" : "Ver tabela"}</Button>
        </div>
      </CardHeader>
      <CardContent>
        {verTabela ? (
          <TabelaSimples
            legenda={`Idade de aposentadoria projetada — ${d.nome}`}
            linhas={FAIXAS.map((faixa, i) => ({ faixa, feminino: d.feminino[i], masculino: d.masculino[i] }))}
            colunas={[{ k: "faixa", r: "Idade projetada" }, { k: "feminino", r: "Feminino", f: fInt }, { k: "masculino", r: "Masculino", f: fInt }]}
          />
        ) : (
          <div className="h-80" role="img" aria-label={`Pirâmide de servidores ativos do ${d.nome} por idade de aposentadoria projetada. Use "Ver tabela" para os valores.`}>
            <ResponsiveContainer>
              <BarChart data={dados} layout="vertical" stackOffset="sign" margin={{ top: 8, right: 48, left: 48, bottom: 0 }} barCategoryGap="18%">
                <CartesianGrid stroke={COR.grade} horizontal={false} />
                <XAxis type="number" domain={[-limite, limite]} {...eixo} tickFormatter={(v) => numero(Math.abs(Number(v)))} />
                <YAxis type="category" dataKey="faixa" width={90} {...eixo} />
                <Tooltip {...dica} formatter={(v, n) => [numero(Math.abs(Number(v))), String(n)]} />
                <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" />
                <Bar dataKey="masculino" name="Masculino" stackId="p" fill={COR_SEXO.masculino} radius={[4, 0, 0, 4]}
                  label={{ position: "left", fontSize: 11, fontWeight: 700, fill: "#1b2340", formatter: (v: unknown) => (Number(v) ? numero(Math.abs(Number(v))) : "") }} />
                <Bar dataKey="feminino" name="Feminino" stackId="p" fill={COR_SEXO.feminino} radius={[0, 4, 4, 0]}
                  label={{ position: "right", fontSize: 11, fontWeight: 700, fill: "#1b2340", formatter: (v: unknown) => (Number(v) ? numero(Number(v)) : "") }} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
const TOTAL_SEGURADOS = MASSA.reduce((a, m) => a + m.total, 0);

/** Receitas e despesas previdenciárias 2025 — projetado (DRAA) x realizado (RREO, Anexo 14). */
const RECEITA_DESPESA_2025 = [
  { item: "Receita", projetado: 4_096_274_511.44, realizado: 4_407_803_214.29 },
  { item: "Despesa", projetado: 4_462_484_435.52 / 1.0704, realizado: 4_462_484_435.52 },
];

const PREMISSAS = [
  { premissa: "Meta atuarial (taxa de juros)", valor: "5,13% a.a.", obs: "Acima da TIR estimada (4,61%), dentro da taxa parâmetro" },
  { premissa: "Crescimento salarial real", valor: "1,67% a.a.", obs: "Revisado de 1,00% pelo Relatório de Análise de Hipóteses" },
  { premissa: "Tábua de mortalidade (válidos e inválidos)", valor: "IBGE 2022 por sexo", obs: "Mínimo legal" },
  { premissa: "Entrada em invalidez", valor: "Álvaro Vindas", obs: "" },
  { premissa: "Contribuição do servidor, aposentado e pensionista", valor: "14%", obs: "" },
  { premissa: "Contribuição patronal (custo normal)", valor: "28%", obs: "" },
  { premissa: "Novos entrantes / rotatividade", valor: "Não utilizados / 0%", obs: "Hipóteses conservadoras" },
];

const DOCUMENTOS = [
  { titulo: "Relatório de Gestão Atuarial 2026", url: "https://www.mtprev.mt.gov.br/documents/d/mt-prev/relatorio-de-gestao-atuarial-2026?download=true" },
  { titulo: "Resultados da Avaliação Atuarial 2026 e Planejamento Atuarial 2027", url: "https://www.mtprev.mt.gov.br/documents/d/mt-prev/resultados-da-avaliacao-atuarial-2026-e-planejamento-atuarial-2027?download=true" },
  { titulo: "Relatório Gerencial e Atuarial do RPPS – Exercício 2026", url: "https://www.mtprev.mt.gov.br/documents/d/mt-prev/relatorio-gerencial-e-atuarial-do-rpps-exercicio-2026-1?download=true" },
  { titulo: "Plano de Trabalho Atuarial 2026", url: "https://www.mtprev.mt.gov.br/documents/d/mt-prev/plano-de-trabalho-atuarial-2026?download=true" },
  { titulo: "Página Gestão Atuarial no portal MTPrev", url: "https://www.mtprev.mt.gov.br/gestao-autuarial" },
];

function Kpi({ rotulo, valor, detalhe, tom }: { rotulo: string; valor: string; detalhe: string; tom?: "bom" | "ruim" }) {
  return (
    <div className="rounded-xl border border-mt-borda bg-white p-4">
      <p className="text-xs font-semibold text-mt-suave">{rotulo}</p>
      <p className="mt-1 text-2xl font-extrabold text-mt-azul">{valor}</p>
      <p className={`mt-1 text-[11px] ${tom === "bom" ? "font-semibold text-mt-verde-escuro" : tom === "ruim" ? "font-semibold text-[#C2410C]" : "text-mt-suave"}`}>{detalhe}</p>
    </div>
  );
}

/** Posição da carteira de investimentos do Plano Previdenciário — outubro/2026 (portal MTPrev, "Posição da Carteira"). */
const CARTEIRA_OUT_2026 = [
  { chave: "tp", nome: "Títulos Públicos", valor: 1_392_272_613.24, cor: "#009A96" },
  { chave: "acoes", nome: "FI Ações", valor: 509_799_938.87, cor: "#548235" },
  { chave: "part", nome: "FI Participações", valor: 276_260_988.87, cor: "#7F7F7F" },
  { chave: "tpf", nome: "Fundos 100% TPF", valor: 177_499_125.1, cor: "#7030A0" },
  { chave: "rf", nome: "FI Renda Fixa", valor: 148_001_488.92, cor: "#8497B0" },
  { chave: "lf", nome: "Letras Financeiras", valor: 147_516_589.61, cor: "#FFC000" },
  { chave: "imob", nome: "FI Imobiliários", valor: 132_853_156.03, cor: "#9C7700" },
  { chave: "ext", nome: "FI Exterior", valor: 96_369_402.13, cor: "#203864" },
  { chave: "deb", nome: "FI Debêntures Infra.", valor: 20_898_389.46, cor: "#70AD47" },
  { chave: "mm", nome: "FI Multimercado", valor: 11_339_651.46, cor: "#C55A11" },
  { chave: "cp", nome: "FI Crédito Privado", valor: 10_177_728.29, cor: "#A5A5A5" },
  { chave: "bdr", nome: "FI BDR", valor: 6_365_462.47, cor: "#D0CECE" },
];
const CARTEIRA_TOTAL = CARTEIRA_OUT_2026.reduce((a, c) => a + c.valor, 0);

interface Fatia { chave: string; nome: string; valor: number; cor: string }

/** Gráfico de rosca com o total no centro e o percentual nas fatias com 2% ou mais (as menores ficam na legenda/tabela). */
function Rosca({ fatias, centro, rotuloCentro }: { fatias: Fatia[]; centro: string; rotuloCentro: string }) {
  const total = fatias.reduce((a, f) => a + f.valor, 0);
  const pct = (v: number) => `${numero((v / total) * 100, 2)}%`;
  return (
    <ResponsiveContainer>
      <PieChart margin={{ top: 16, right: 16, bottom: 16, left: 16 }}>
        <Pie
          data={fatias}
          dataKey="valor"
          nameKey="nome"
          cx="50%"
          cy="50%"
          innerRadius="52%"
          outerRadius="80%"
          startAngle={90}
          endAngle={-270}
          stroke="#fff"
          strokeWidth={2}
          isAnimationActive={false}
          labelLine={false}
          label={({ x, y, value, textAnchor }) =>
            Number(value) / total >= 0.02 ? (
              <text x={x} y={y} textAnchor={textAnchor} dominantBaseline="central" fontSize={11} fontWeight={700} fill="#1b2340">
                {pct(Number(value))}
              </text>
            ) : null
          }
        >
          {fatias.map((f) => <Cell key={f.chave} fill={f.cor} />)}
        </Pie>
        <text x="50%" y="47%" textAnchor="middle" dominantBaseline="central" fontSize={20} fontWeight={800} fill="#1d357f">{centro}</text>
        <text x="50%" y="56%" textAnchor="middle" dominantBaseline="central" fontSize={11} fontWeight={600} fill="#4A5578">{rotuloCentro}</text>
        <Tooltip {...dica} formatter={(v, n) => [`R$ ${numero(Number(v), 2)} (${pct(Number(v))})`, String(n)]} />
      </PieChart>
    </ResponsiveContainer>
  );
}

/** Legenda em lista: cor, nome, valor e percentual (substitui a legenda do Recharts, que fica ilegível com muitas fatias). */
function LegendaFatias({ fatias, casasBi = 2 }: { fatias: Fatia[]; casasBi?: number }) {
  const total = fatias.reduce((a, f) => a + f.valor, 0);
  return (
    <ul className="space-y-1.5 text-sm">
      {fatias.map((f) => (
        <li key={f.chave} className="flex items-center gap-2">
          <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: f.cor }} aria-hidden />
          <span className="flex-1 text-[#1b2340]">{f.nome}</span>
          <span className="tabular-nums text-mt-suave">{f.valor >= BI ? bi(f.valor, casasBi) : `R$ ${numero(f.valor / 1e6, 1)} mi`}</span>
          <span className="w-14 text-right font-semibold tabular-nums text-mt-azul">{numero((f.valor / total) * 100, 2)}%</span>
        </li>
      ))}
      <li className="flex items-center gap-2 border-t border-mt-borda pt-1.5 font-bold text-mt-azul">
        <span className="flex-1">Total</span>
        <span className="tabular-nums">R$ {numero(total, 2)}</span>
      </li>
    </ul>
  );
}

const fBi = (v: unknown) => bi(Number(v));
const fInt = (v: unknown) => numero(Number(v));

export function GestaoAtuarial() {
  const [aa25, aa26] = [AA_2025, AA_2026];
  const varPrev = variacao(aa26.deficit_prev, aa25.deficit_prev);
  const varAtivo = variacao(aa26.ativo_prev, aa25.ativo_prev);
  const varFin = variacao(aa26.deficit_fin, aa25.deficit_fin);
  const prev = MASSA_PREV;
  return (
    <>
      <TituloPainel
        titulo="Gestão atuarial"
        descricao="Equilíbrio do RPPS de Mato Grosso segundo a Avaliação Atuarial 2026 (data focal 31/12/2025). Dados públicos do portal MTPrev."
      />

      <section aria-label="Indicadores atuariais" className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi rotulo="Déficit atuarial consolidado" valor={bi(DEFICIT_TOTAL, 1)} detalhe="Financeiro + Militares + Previdenciário" />
        <Kpi rotulo="Déficit do Plano Previdenciário" valor={bi(aa26.deficit_prev)} detalhe={`${pctFmt(varPrev)} em relação à AA 2025`} tom="bom" />
        <Kpi rotulo="Patrimônio do Plano Previdenciário" valor={bi(aa26.ativo_prev)} detalhe={`${pctFmt(varAtivo)} em relação à AA 2025`} tom="bom" />
        <Kpi rotulo="Déficit do Plano Financeiro" valor={bi(aa26.deficit_fin)} detalhe={`${pctFmt(varFin)} em relação à AA 2025 — coberto pelo Tesouro`} />
        <Kpi rotulo="Segurados (ativos, aposentados e pensionistas)" valor={numero(TOTAL_SEGURADOS)} detalhe="Base cadastral 09/2025, três planos" />
        <Kpi rotulo="Ativos por beneficiário — Previdenciário" valor={numero(prev.razao, 2)} detalhe="2,45 em 2023 → 2,57 em 2025" tom="bom" />
        <Kpi rotulo="Ativos por beneficiário — Financeiro" valor={numero(MASSA_FIN.razao, 2)} detalhe="Plano fechado e em extinção" tom="ruim" />
        <Kpi rotulo="Meta atuarial" valor="5,13% a.a." detalhe="Taxa de juros real adotada nos dois planos" />
      </section>

      <Alerta tipo="aviso" titulo="Ponto de atenção" className="mb-6">
        A partir de 2038 as despesas do Plano Previdenciário devem superar as receitas de contribuições. O patrimônio acumulado
        mantém a liquidez para pagar os benefícios, mas a rentabilidade dos investimentos passa a ser decisiva.
      </Alerta>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="text-base">Composição do déficit atuarial</CardTitle><CardDescription>Participação de cada plano no déficit total (Avaliação Atuarial 2026)</CardDescription></CardHeader>
          <CardContent className="space-y-4">
            <div className="h-64" role="img" aria-label="Gráfico de rosca do déficit por plano. Os valores estão na lista abaixo.">
              <Rosca fatias={DEFICIT_2026} centro={bi(DEFICIT_TOTAL, 1)} rotuloCentro="de déficit total" />
            </div>
            <LegendaFatias fatias={DEFICIT_2026} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base">Posição da carteira — outubro/2026</CardTitle><CardDescription>Ativos sob gestão do Plano Previdenciário por segmento</CardDescription></CardHeader>
          <CardContent className="space-y-4">
            <div className="h-64" role="img" aria-label="Gráfico de rosca da carteira de investimentos. Os valores estão na lista abaixo.">
              <Rosca fatias={CARTEIRA_OUT_2026} centro={`R$ ${numero(CARTEIRA_TOTAL / BI, 3)} bi`} rotuloCentro="de ativos sob gestão" />
            </div>
            <LegendaFatias fatias={CARTEIRA_OUT_2026} />
            <p className="text-xs text-mt-suave">Projeção de desinvestimento a partir de 2038.</p>
          </CardContent>
        </Card>

        <GraficoCard
          titulo="Plano Previdenciário: patrimônio x déficit"
          descricao="O ativo do plano cresce e o déficit técnico cai (em R$ bilhões)"
          tabela={<TabelaSimples legenda="Previdenciário por avaliação" linhas={EVOLUCAO} colunas={[{ k: "ano", r: "Avaliação" }, { k: "ativo_prev", r: "Ativo do plano", f: fBi }, { k: "deficit_prev", r: "Déficit técnico", f: fBi }]} />}
        >
          <ResponsiveContainer>
            <BarChart data={EVOLUCAO.map((e) => ({ ano: e.ano, ativo: e.ativo_prev / BI, deficit: e.deficit_prev / BI }))} margin={{ top: 8, right: 8, left: -16, bottom: 0 }} barCategoryGap="25%">
              <CartesianGrid stroke={COR.grade} vertical={false} />
              <XAxis dataKey="ano" {...eixo} />
              <YAxis {...eixo} />
              <Tooltip {...dica} formatter={(v) => `R$ ${numero(Number(v), 2)} bi`} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="ativo" name="Ativo do plano" fill={COR.verde} radius={[4, 4, 0, 0]} />
              <Bar dataKey="deficit" name="Déficit técnico" fill={COR.laranja} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </GraficoCard>

        <GraficoCard
          titulo="Massa segurada por plano"
          descricao="Ativos, aposentados e pensionistas em 09/2025"
          tabela={<TabelaSimples legenda="Massa segurada" linhas={MASSA} colunas={[{ k: "plano", r: "Plano" }, { k: "ativos", r: "Ativos", f: fInt }, { k: "aposentados", r: "Aposentados", f: fInt }, { k: "pensionistas", r: "Pensionistas", f: fInt }, { k: "total", r: "Total", f: fInt }, { k: "razao", r: "Ativos/benef.", f: (v) => numero(Number(v), 2) }]} />}
        >
          <ResponsiveContainer>
            <BarChart data={MASSA} margin={{ top: 8, right: 8, left: -8, bottom: 0 }} barCategoryGap="25%">
              <CartesianGrid stroke={COR.grade} vertical={false} />
              <XAxis dataKey="plano" {...eixo} />
              <YAxis {...eixo} tickFormatter={(v) => numero(Number(v))} />
              <Tooltip {...dica} formatter={(v) => numero(Number(v))} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="ativos" name="Ativos" stackId="m" fill={COR.azul} stroke="#fff" strokeWidth={2} />
              <Bar dataKey="aposentados" name="Aposentados" stackId="m" fill={COR.verde} stroke="#fff" strokeWidth={2} />
              <Bar dataKey="pensionistas" name="Pensionistas" stackId="m" fill="#F2A600" stroke="#fff" strokeWidth={2} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </GraficoCard>

        <GraficoCard
          titulo="Receitas e despesas previdenciárias 2025"
          descricao="Projetado na avaliação x realizado no RREO (em R$ bilhões)"
          tabela={<TabelaSimples legenda="Receitas e despesas 2025" linhas={RECEITA_DESPESA_2025.map((r) => ({ ...r, desvio: pctFmt(variacao(r.realizado, r.projetado)) }))} colunas={[{ k: "item", r: "Item" }, { k: "projetado", r: "Projetado", f: fBi }, { k: "realizado", r: "Realizado", f: fBi }, { k: "desvio", r: "Desvio" }]} />}
        >
          <ResponsiveContainer>
            <BarChart data={RECEITA_DESPESA_2025.map((r) => ({ item: r.item, projetado: r.projetado / BI, realizado: r.realizado / BI }))} margin={{ top: 8, right: 8, left: -16, bottom: 0 }} barCategoryGap="30%">
              <CartesianGrid stroke={COR.grade} vertical={false} />
              <XAxis dataKey="item" {...eixo} />
              <YAxis {...eixo} />
              <Tooltip {...dica} formatter={(v) => `R$ ${numero(Number(v), 2)} bi`} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="projetado" name="Projetado" fill="#9AA3B2" radius={[4, 4, 0, 0]} />
              <Bar dataKey="realizado" name="Realizado" fill={COR.azul} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </GraficoCard>

        <PiramideAposentadoria />

        <Card>
          <CardHeader><CardTitle className="text-base">Premissas da Avaliação Atuarial 2026</CardTitle><CardDescription>Hipóteses que mais afetam o resultado</CardDescription></CardHeader>
          <CardContent><TabelaSimples legenda="Premissas atuariais" linhas={PREMISSAS} colunas={[{ k: "premissa", r: "Premissa" }, { k: "valor", r: "Valor" }, { k: "obs", r: "Observação", f: (v) => String(v || "—") }]} /></CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base">Documentos de origem</CardTitle><CardDescription>Publicados na página Gestão Atuarial do MTPrev</CardDescription></CardHeader>
          <CardContent>
            <ul className="space-y-2 text-sm">
              {DOCUMENTOS.map((d) => (
                <li key={d.url}>
                  <a href={d.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-mt-azul-acao hover:underline">
                    {d.titulo} <ExternalLink className="h-3.5 w-3.5" aria-hidden /><span className="sr-only">(abre em nova aba)</span>
                  </a>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
      <p className="mt-4 text-xs text-mt-suave">
        Valores fixos extraídos dos relatórios públicos. Na despesa projetada de 2025, o relatório informa apenas o realizado e o desvio de +7,04%; o projetado foi derivado desses dois números.
      </p>
    </>
  );
}
