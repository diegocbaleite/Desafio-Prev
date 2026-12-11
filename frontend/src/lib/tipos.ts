export type Perfil = "CIDADAO" | "GESTOR";

export const NOMES_PERFIS: Record<Perfil, string> = { CIDADAO: "Cidadão", GESTOR: "Gestor (painel)" };

export interface Usuario {
  id: string;
  nome: string;
  email: string;
  perfis: Perfil[];
  ativo: boolean;
  preferencias: Record<string, unknown> | null;
  permissoes?: string[];
}

export interface Pagina<T> {
  itens: T[];
  total: number;
  pagina: number;
  tamanho: number;
}

export interface CampoServico {
  nome: string;
  rotulo: string;
  tipo: "texto" | "data" | "email" | "telefone" | "numero" | "opcao" | "texto_longo" | "booleano";
  obrigatorio: boolean;
  opcoes?: string[];
  ajuda?: string;
}

export interface DocumentoExigido {
  tipo: string;
  rotulo: string;
  obrigatorio: boolean;
  responsavel?: "requerente" | "orgao_origem";
  fonte?: string;
  condicao?: Record<string, unknown>;
}

export interface FonteServico {
  id: string;
  titulo: string;
  url: string;
}

export interface Servico {
  codigo: string;
  nome: string;
  descricao: string;
  categoria: string;
  publico_alvo: string[];
  campos: CampoServico[];
  documentos_exigidos: DocumentoExigido[];
  regras: { codigo: string; descricao: string; fonte?: string }[];
  fontes: FonteServico[];
  limitacoes: string | null;
  versao: string;
  disponibilidade: "disponivel" | "orientativo" | "indisponivel";
  gera_protocolo: boolean;
}

export interface Documento {
  id: string;
  nome_original: string;
  formato: string;
  tamanho_bytes: number;
  status: string;
  tipo_documental: string | null;
  metodo_extracao: string | null;
  paginas: number | null;
  erro: string | null;
  origem: string;
  criado_em: string;
  sha256: string;
}

export interface Pendencia {
  id: string;
  tipo: string;
  descricao: string;
  fonte: string | null;
  situacao: string;
  criado_em: string;
  resolvida_em: string | null;
}

export interface SolicitacaoResumo {
  id: string;
  protocolo: string;
  categoria: string;
  servico_nome: string;
  situacao: string;
  situacao_rotulo: string;
  criado_em: string;
  atualizado_em: string;
  responsavel_nome: string | null;
  solicitante_nome: string | null;
  pendencias_abertas: number;
}

export interface SolicitacaoDetalhe extends SolicitacaoResumo {
  descricao: string;
  dados_informados: Record<string, unknown>;
  documentos: Documento[];
  pendencias: Pendencia[];
  pode_complementar: boolean;
  resposta_disponivel: boolean;
  possivel_duplicata: boolean;
  categoria_sugerida: string | null;
}

export interface Historico {
  id: string;
  de_situacao: string | null;
  para_situacao: string;
  evento: string;
  descricao: string;
  ator: string;
  criado_em: string;
}

export interface AnexoResultado {
  nome: string;
  status: string;
  documento_id: string | null;
  mensagem: string | null;
  formato: string | null;
}

export interface RespostaPublica {
  protocolo: string;
  servico: string;
  resposta: string;
  pendencias: string[];
  fontes: { titulo: string; url?: string | null; pagina?: number | null }[];
  versao: number;
  aprovada_em: string;
  aviso: string;
}

export interface FonteChat {
  identificador: string;
  titulo: string;
  url?: string | null;
  pagina?: number | null;
  situacao_vigencia?: string;
}

export interface Mensagem {
  id: string;
  papel: "usuario" | "assistente";
  conteudo: string;
  origem: string;
  intencao: string | null;
  servico_codigo: string | null;
  fontes: FonteChat[] | null;
  encaminhada_humano: boolean;
  alerta_seguranca: boolean;
  modo_geracao: string | null;
  criado_em: string;
}

export interface Conversa {
  id: string;
  titulo: string;
  ativa: boolean;
  criado_em: string;
  expira_em: string;
}

export interface Troca {
  mensagem_usuario: Mensagem;
  resposta: Mensagem;
  sugestoes: string[];
  acoes: { rotulo: string; link: string }[];
  perfil: { rotulo: string; valor: string }[];
}

export interface MinutaInfo {
  id: string;
  versao: number;
  situacao: string;
  autoria: string;
  modelo: string;
  versao_prompt: string;
  cobertura_evidencias: string;
  hash_conteudo: string;
  minuta_texto: string;
  dicionario: Dicionario;
  criado_em: string;
  revisoes: { decisao: string; justificativa: string; versao: number; revisor_id: string; criado_em: string }[];
}

export interface Dicionario {
  protocolo: string;
  categoria: string;
  servico_nome: string;
  dados_extraidos: Record<string, { valor: string | number | boolean | null; origem: string; documento?: string | null; pagina?: number | null; linha?: number | null; trecho?: string | null }>;
  verificacoes: { codigo: string; descricao: string; resultado: string; detalhe?: string | null; fonte?: string | null }[];
  fontes: { documento_id: string; identificador: string; titulo: string; url?: string | null; pagina?: number | null; trecho: string; situacao_vigencia: string; pontuacao?: number | null }[];
  pendencias: { tipo: string; descricao: string; fonte?: string | null; visivel_cidadao?: boolean }[];
  resultado_proposto: { tipo: string; resumo: string; cobertura_evidencias: string; detalhes?: Record<string, unknown> | null } | null;
  minuta_resposta: string | null;
  versao: number;
  modelo: string;
  versao_prompt: string;
  limitacoes: string[];
  aviso: string;
}

export interface Analise {
  acoes: {
    decidir: boolean;
    editar_minuta: boolean;
    corrigir_dados: boolean;
    reprocessar: boolean;
    assumir: boolean;
    orientacao: string;
  };
  solicitacao: SolicitacaoDetalhe;
  minuta_vigente: { id: string; versao: number; situacao: string; hash_conteudo: string } | null;
  dados_extraidos: {
    id: string;
    documento: string | null;
    tipo: string;
    campo: string | null;
    valor: string | null;
    valor_normalizado: string | null;
    pagina: number | null;
    linha: number | null;
    trecho: string;
    metodo: string;
    corrigido: boolean;
    valor_original: string | null;
  }[];
  verificacoes: { codigo: string; descricao: string; resultado: string; detalhe: string | null; fonte: string | null }[];
  minutas: MinutaInfo[];
}

export interface ResumoGestao {
  total: number;
  aguardando_aprovacao: number;
  relatorios_pendentes: number;
  em_correcao: number;
  aguardando_cidadao: number;
  respondidas: number;
  por_situacao: Record<string, number>;
}

export interface Relatorio {
  id: string;
  grupo_id: string;
  versao: number;
  titulo: string;
  periodo_inicio: string | null;
  periodo_fim: string | null;
  filtros: Record<string, unknown>;
  texto: string;
  indicadores_utilizados: string[];
  limitacoes: string;
  situacao: string;
  modelo: string;
  versao_prompt: string;
  hash_conteudo: string;
  solicitado_por_id: string;
  editado_por_id: string | null;
  criado_em: string;
  publicado_em: string | null;
  snapshot_id: string;
}

export interface DocumentoAcervo {
  id: string;
  identificador: string;
  titulo: string;
  orgao: string;
  tipo_documental: string;
  formato: string;
  url: string | null;
  data_publicacao: string | null;
  data_acesso: string | null;
  versao_rotulo: string | null;
  situacao_vigencia: string;
  servicos_relacionados: string[];
  finalidade: string | null;
  status_autorizacao: string;
  contem_dados_pessoais: boolean;
  ativo: boolean;
  motivo_desativacao: string | null;
  criado_em: string;
}

export interface Notificacao {
  id: string;
  titulo: string;
  mensagem: string;
  link: string | null;
  lida: boolean;
  criado_em: string;
}
