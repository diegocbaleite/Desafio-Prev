import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bot, ExternalLink, RefreshCw } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { TituloPainel } from "@/components/layout";
import { RoboMascote } from "@/components/RoboMascote";
import { Alerta, Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Carregando, Paginacao, Select, Tabela, Td, Th, Vazio } from "@/components/ui";
import { api, mensagemErro } from "@/lib/api";
import { dataHora, numero, percentual } from "@/lib/utils";
import { COR, GraficoCard, TabelaSimples, dica, eixo } from "@/pages/painel-gestao";

// Robô de solidez bancária: o backend consulta o IF.data do Banco Central (diariamente e sob demanda)
// e ranqueia os bancos como contraparte para aplicações do RPPS (CDB, Letras Financeiras, poupança).

interface Banco {
  posicao: number; codigo: string; nome: string; segmento: string; tipo: string; uf: string | null;
  ativo_total: number; patrimonio_liquido: number; lucro_liquido: number | null;
  basileia: number | null; capital_principal: number | null; alavancagem: number | null; imobilizacao: number | null; roe: number | null;
  nota: number; notas_criterio: Record<string, number>; alertas: string[]; situacao: "regular" | "atencao";
}
interface Ranking {
  data_base: string; gerado_em: string; total_bancos: number; meses_resultado: number;
  contexto: { selic_meta: { data: string; valor: number } | null; ipca_12m: { data: string; valor: number } | null };
  criterios: { chave: string; nome: string; peso: number; maior: boolean }[];
  fontes: { nome: string; url: string }[];
  bancos: Banco[];
  origem?: "bcb" | "snapshot";
}
interface Execucao { executando: boolean; iniciado_em: string | null; terminado_em: string | null; erro: string | null }
interface Resposta { ranking: Ranking | null; execucao: Execucao }

// Exposição da carteira MTPrev a ativos de emissão bancária — "Posição da Carteira", Outubro/2026.
const CARTEIRA_TOTAL = 2_929_354_534.45;
const LETRAS_FINANCEIRAS = 147_516_589.61;

const FILTROS: Record<string, string[]> = {
  S1: ["S1"],
  "S1-S2": ["S1", "S2"],
  "S1-S3": ["S1", "S2", "S3"],
  "S1-S4": ["S1", "S2", "S3", "S4"],
};
const POR_PAGINA = 5;
const bi = (v: number) => (v >= 1e9 ? `R$ ${numero(v / 1e9, 1)} bi` : `R$ ${numero(v / 1e6, 0)} mi`);
const curto = (nome: string) => nome.replace(/\s*(S\.A\.|S\/A|- BANCO.*|BANCO MÚLTIPLO|BANCO MULTIPLO).*$/i, "").slice(0, 28);

export function RoboBancos() {
  const qc = useQueryClient();
  const [faixa, setFaixa] = useState("S1-S2");
  const [ocultarAlertas, setOcultarAlertas] = useState(true);
  const [pagina, setPagina] = useState(1);
  // Enquanto o robô roda no servidor, a tela consulta a situação a cada 3 s.
  const q = useQuery({
    queryKey: ["robo-bancos"],
    queryFn: () => api<Resposta>("/investimentos/bancos"),
    refetchInterval: (query) => (query.state.data?.execucao.executando ? 3000 : false),
  });
  const rodar = useMutation({
    mutationFn: () => api<{ iniciado: boolean; execucao: Execucao }>("/investimentos/bancos/atualizar", { method: "POST" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["robo-bancos"] }),
  });
  const execucao = q.data?.execucao;
  const ranking = q.data?.ranking ?? null;
  const executando = Boolean(execucao?.executando) || rodar.isPending;
  const segundos = useSegundosDesde(execucao?.executando ? execucao.iniciado_em : null);

  const lista = useMemo(() => {
    const segs = FILTROS[faixa] ?? [];
    return (ranking?.bancos ?? [])
      .filter((b) => segs.includes(b.segmento) && (!ocultarAlertas || b.situacao === "regular"))
      .map((b, i) => ({ ...b, posicao: i + 1 }));
  }, [ranking, faixa, ocultarAlertas]);
  const top = lista.slice(0, 10).map((b) => ({ banco: curto(b.nome), nota: b.nota }));

  return (
    <>
      <TituloPainel
        titulo={<span className="inline-flex items-center gap-2">Banco Central — Robô de Investimento <RoboMascote className="h-10 w-10" /></span>}
        descricao={<>Ranking de solidez dos bancos como contraparte para aplicações do MTPrev, calculado com dados públicos do IF.data (BCB). <strong>O robô consulta o Banco Central sozinho todos os dias às 6h30</strong> (horário de Cuiabá); se o BCB não responder, tenta de novo às 6h40, 7h00 e 7h40.</>}
        acoes={<Button onClick={() => rodar.mutate()} carregando={executando} disabled={executando}><RefreshCw className="h-4 w-4" aria-hidden /> {executando ? "Robô consultando…" : "Consultar Banco Central agora"}</Button>}
      />
      <Alerta tipo="aviso" className="mb-4" titulo="Apoio à decisão — não é recomendação de investimento">
        A nota mede <strong>solidez e risco de contraparte</strong> (capital, alavancagem, rentabilidade e porte); não considera a taxa
        oferecida, que o Banco Central não publica por banco. Antes de aplicar, confirme o credenciamento da instituição, o enquadramento
        na Resolução CMN nº 4.963/2021 e na Política de Investimentos, a lista de instituições habilitadas do Ministério da Previdência e a
        deliberação do Comitê de Investimentos.
      </Alerta>
      {rodar.isError && <Alerta tipo="erro" className="mb-4">{mensagemErro(rodar.error)}</Alerta>}
      {execucao?.executando && (
        <Alerta tipo="info" className="mb-4" titulo={`O robô está consultando o Banco Central… (${segundos} s)`}>
          Normalmente leva de 15 a 30 segundos; se o serviço IF.data estiver lento, pode levar até 5 minutos. Você pode sair desta tela —
          a consulta continua no servidor. {ranking && "Enquanto isso, abaixo estão os últimos dados salvos."}
        </Alerta>
      )}
      {!execucao?.executando && execucao?.erro && (
        <Alerta tipo="erro" className="mb-4" titulo="A última consulta não foi concluída">
          {execucao.erro} {ranking && "Os dados abaixo são da última consulta bem-sucedida."}
        </Alerta>
      )}
      {ranking?.origem === "snapshot" && !execucao?.executando && (
        <Alerta tipo="info" className="mb-4">
          Exibindo o retrato inicial do IF.data (data-base {ranking.data_base}) que acompanha o sistema. Clique em “Consultar Banco Central agora” para atualizar.
        </Alerta>
      )}
      {q.isLoading && <Carregando />}
      {q.isError && <Alerta tipo="erro">{mensagemErro(q.error)}</Alerta>}
      {q.data && !ranking && !executando && (
        <Vazio titulo="O robô ainda não rodou.">Clique em “Consultar Banco Central agora” ou aguarde a execução diária das 6h30.</Vazio>
      )}
      {ranking && (
        <>
          <section className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-5" aria-label="Resumo">
            {[
              ["Data-base IF.data", ranking.data_base, `consultado em ${dataHora(ranking.gerado_em)} (Cuiabá)`],
              ["Bancos analisados", numero(ranking.total_bancos), "segmentos S1 a S4"],
              ["Meta Selic", ranking.contexto.selic_meta ? `${numero(ranking.contexto.selic_meta.valor, 2)}% a.a.` : "—", "SGS 432"],
              ["IPCA 12 meses", ranking.contexto.ipca_12m ? `${numero(ranking.contexto.ipca_12m.valor, 2)}%` : "—", ranking.contexto.ipca_12m ? `até ${ranking.contexto.ipca_12m.data.slice(3)}` : "SGS 13522"],
              ["Letras Financeiras na carteira", bi(LETRAS_FINANCEIRAS), `${numero((LETRAS_FINANCEIRAS / CARTEIRA_TOTAL) * 100, 2)}% da carteira (10/2026)`],
            ].map(([r, v, s]) => (
              <div key={r} className="rounded-xl border border-mt-borda bg-white p-4">
                <p className="text-xs font-semibold text-mt-suave">{r}</p>
                <p className="mt-1 text-lg font-extrabold text-mt-azul">{v}</p>
                <p className="text-xs text-mt-suave">{s}</p>
              </div>
            ))}
          </section>

          <div className="mb-4 flex flex-wrap items-end gap-4">
            <label className="text-sm font-semibold text-mt-azul">
              Segmento prudencial
              <Select className="mt-1 block" value={faixa} onChange={(e) => { setFaixa(e.target.value); setPagina(1); }}>
                <option value="S1">S1 — grandes bancos (sistêmicos)</option>
                <option value="S1-S2">S1 e S2 — grande porte</option>
                <option value="S1-S3">S1 a S3 — inclui médio porte</option>
                <option value="S1-S4">S1 a S4 — todos os analisados</option>
              </Select>
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={ocultarAlertas} onChange={(e) => { setOcultarAlertas(e.target.checked); setPagina(1); }} />
              Ocultar bancos com sinais de alerta
            </label>
          </div>

          {lista.length === 0 ? <Vazio titulo="Nenhum banco no filtro." /> : (
            <>
              <div className="mb-5 grid gap-5 xl:grid-cols-[2fr_1fr]">
                <GraficoCard
                  titulo="Os 10 bancos mais sólidos no filtro"
                  descricao="Nota de 0 a 100 (percentil ponderado entre os bancos S1–S4)"
                  tabela={<TabelaSimples legenda="Top 10 por nota" linhas={top} colunas={[{ k: "banco", r: "Banco" }, { k: "nota", r: "Nota", f: (v) => numero(v as number, 1) }]} />}
                >
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={top} layout="vertical" margin={{ left: 8, right: 24 }}>
                      <CartesianGrid horizontal={false} stroke={COR.grade} />
                      <XAxis type="number" domain={[0, 100]} {...eixo} />
                      <YAxis type="category" dataKey="banco" width={170} {...eixo} interval={0} />
                      <Tooltip {...dica} formatter={(v) => [numero(Number(v), 1), "Nota"]} />
                      <Bar dataKey="nota" fill={COR.verde} radius={[0, 4, 4, 0]} label={{ position: "right", fontSize: 11, fill: COR.eixo, formatter: (v: unknown) => numero(Number(v), 0) }} />
                    </BarChart>
                  </ResponsiveContainer>
                </GraficoCard>
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-base"><Bot className="h-5 w-5 text-mt-verde-escuro" aria-hidden /> Como o robô calcula</CardTitle>
                    <CardDescription>Cada critério vira um percentil entre os bancos analisados; a nota é a média ponderada.</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3 text-sm">
                    <ul className="space-y-1">
                      {ranking.criterios.map((c) => (
                        <li key={c.chave} className="flex justify-between gap-2"><span>{c.nome} <span className="text-mt-suave">({c.maior ? "maior é melhor" : "menor é melhor"})</span></span><strong>{c.peso}%</strong></li>
                      ))}
                    </ul>
                    <p className="text-xs text-mt-suave">
                      ROE = lucro líquido do {ranking.meses_resultado === 6 ? "semestre" : "trimestre"} anualizado ÷ patrimônio líquido. Alertas: Basileia
                      &lt; 10,5%, alavancagem &lt; 3%, imobilização &gt; 50%, prejuízo ou PL não positivo. Cooperativas não entram no ranking.
                    </p>
                    <ul className="space-y-1 text-xs">
                      {ranking.fontes.map((f) => (
                        <li key={f.url}><a className="inline-flex items-center gap-1 text-mt-azul underline" href={f.url} target="_blank" rel="noreferrer">{f.nome} <ExternalLink className="h-3 w-3" aria-hidden /></a></li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>
              </div>

              <Tabela legenda={`Ranking de solidez bancária — data-base ${ranking.data_base}`}>
                <thead><tr><Th>#</Th><Th>Banco</Th><Th>Seg.</Th><Th>Nota</Th><Th>Basileia</Th><Th>Capital principal</Th><Th>Alavancagem</Th><Th>ROE a.a.</Th><Th>Ativo total</Th><Th>Patrimônio líquido</Th><Th>Situação</Th></tr></thead>
                <tbody>{lista.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA).map((b) => (
                  <tr key={b.codigo}>
                    <Td>{b.posicao}</Td>
                    <Td><span className="font-semibold">{b.nome}</span><p className="text-xs text-mt-suave">{b.tipo}{b.uf ? ` · ${b.uf}` : ""}</p></Td>
                    <Td><Badge tom="azul">{b.segmento}</Badge></Td>
                    <Td className="font-bold text-mt-azul">{numero(b.nota, 1)}</Td>
                    <Td>{percentual(b.basileia)}</Td><Td>{percentual(b.capital_principal)}</Td><Td>{percentual(b.alavancagem)}</Td><Td>{percentual(b.roe)}</Td>
                    <Td className="whitespace-nowrap">{bi(b.ativo_total)}</Td><Td className="whitespace-nowrap">{bi(b.patrimonio_liquido)}</Td>
                    <Td>{b.situacao === "regular" ? <Badge tom="verde">regular</Badge> : <><Badge tom="amarelo">atenção</Badge><ul className="mt-1 text-xs text-amber-900">{b.alertas.map((a) => <li key={a}>{a}</li>)}</ul></>}</Td>
                  </tr>
                ))}</tbody>
              </Tabela>
              <Paginacao pagina={pagina} total={lista.length} tamanho={POR_PAGINA} onMudar={setPagina} />
            </>
          )}
        </>
      )}
    </>
  );
}

function useSegundosDesde(iso: string | null): number {
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    if (!iso) return;
    const t = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(t);
  }, [iso]);
  return iso ? Math.max(0, Math.round((agora - new Date(iso).getTime()) / 1000)) : 0;
}
