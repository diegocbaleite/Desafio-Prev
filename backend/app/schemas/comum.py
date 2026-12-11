from __future__ import annotations

import uuid
from datetime import date, datetime
from typing import Annotated, Generic, Literal, TypeVar

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.security.rbac import Perfil

T = TypeVar("T")


class Orm(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class Pagina(BaseModel, Generic[T]):
    itens: list[T]
    total: int
    pagina: int
    tamanho: int


class Erro(BaseModel):
    codigo: str
    mensagem: str
    detalhes: object | None = None
    correlation_id: str | None = None


class RespostaErro(BaseModel):
    erro: Erro


# ---------------- auth / usuários
class LoginIn(BaseModel):
    email: EmailStr
    senha: str = Field(min_length=1, max_length=200)


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expira_em_segundos: int


class UsuarioOut(Orm):
    id: uuid.UUID
    nome: str
    email: str
    perfis: list[str] = Field(validation_alias="codigos_perfis")
    ativo: bool
    preferencias: dict | None = None


class MeOut(UsuarioOut):
    permissoes: list[str]


class CadastroIn(BaseModel):
    nome: str = Field(min_length=3, max_length=160)
    email: EmailStr
    senha: str = Field(min_length=10, max_length=200)
    aceite_privacidade: bool


class RecuperarIn(BaseModel):
    email: EmailStr


class RedefinirIn(BaseModel):
    token: str = Field(min_length=20, max_length=200)
    nova_senha: str = Field(min_length=10, max_length=200)


class PreferenciasIn(BaseModel):
    tamanho_fonte: int | None = Field(default=None, ge=80, le=200)
    alto_contraste: bool | None = None
    tema_escuro: bool | None = None


class UsuarioAdminIn(BaseModel):
    nome: str = Field(min_length=3, max_length=160)
    email: EmailStr
    senha: str = Field(min_length=10, max_length=200)
    perfis: list[Perfil] = Field(min_length=1, max_length=1)


class UsuarioAdminUpdate(BaseModel):
    perfis: list[Perfil] | None = Field(default=None, min_length=1, max_length=1)
    ativo: bool | None = None


# ---------------- serviços
class ServicoOut(Orm):
    codigo: str
    nome: str
    descricao: str
    categoria: str
    publico_alvo: list
    campos: list
    documentos_exigidos: list
    regras: list
    fontes: list
    limitacoes: str | None
    versao: str
    disponibilidade: str
    gera_protocolo: bool = True


class ServicoUpdate(BaseModel):
    disponibilidade: str | None = Field(default=None, pattern="^(disponivel|orientativo|indisponivel)$")
    descricao: str | None = Field(default=None, min_length=10, max_length=2000)


# ---------------- solicitações
class DocumentoOut(Orm):
    id: uuid.UUID
    nome_original: str
    formato: str
    tamanho_bytes: int
    status: str
    tipo_documental: str | None
    metodo_extracao: str | None
    paginas: int | None
    erro: str | None
    origem: str
    criado_em: datetime
    sha256: str


class PendenciaOut(Orm):
    id: uuid.UUID
    tipo: str
    descricao: str
    fonte: str | None
    situacao: str
    criado_em: datetime
    resolvida_em: datetime | None


class SolicitacaoResumo(BaseModel):
    id: uuid.UUID
    protocolo: str
    categoria: str
    servico_nome: str
    situacao: str
    situacao_rotulo: str
    criado_em: datetime
    atualizado_em: datetime
    responsavel_nome: str | None = None
    solicitante_nome: str | None = None
    pendencias_abertas: int = 0


class SolicitacaoDetalhe(SolicitacaoResumo):
    descricao: str
    dados_informados: dict
    documentos: list[DocumentoOut]
    pendencias: list[PendenciaOut]
    pode_complementar: bool
    resposta_disponivel: bool
    possivel_duplicata: bool = False
    categoria_sugerida: str | None = None


class HistoricoOut(Orm):
    id: uuid.UUID
    de_situacao: str | None
    para_situacao: str
    evento: str
    descricao: str
    ator: str
    criado_em: datetime


class AnexoResultado(BaseModel):
    nome: str
    status: str
    documento_id: str | None = None
    mensagem: str | None = None
    formato: str | None = None


class CriacaoOut(BaseModel):
    solicitacao: SolicitacaoDetalhe
    anexos: list[AnexoResultado]
    criada: bool


class RespostaPublicaOut(BaseModel):
    protocolo: str
    servico: str
    resposta: str
    pendencias: list[str]
    fontes: list[dict]
    versao: int
    aprovada_em: datetime
    aviso: str


# ---------------- revisão
class DecisaoIn(BaseModel):
    justificativa: str = Field(min_length=5, max_length=3000)
    versao: int = Field(ge=1)
    hash_conteudo: str = Field(min_length=64, max_length=64)


class EdicaoMinutaIn(BaseModel):
    minuta_texto: str = Field(min_length=20, max_length=20000)
    versao_base: int = Field(ge=1)
    justificativa: str = Field(min_length=5, max_length=1000)
    dados_corrigidos: dict | None = None


class CorrecaoDadoIn(BaseModel):
    valor: str = Field(max_length=2000)
    justificativa: str = Field(min_length=5, max_length=500)


# ---------------- chat
class ConversaOut(Orm):
    id: uuid.UUID
    titulo: str
    ativa: bool
    criado_em: datetime
    expira_em: datetime


class MensagemIn(BaseModel):
    conteudo: str = Field(min_length=1, max_length=4000)
    origem: Literal["texto", "audio"] = "texto"


class MensagemPublicaIn(BaseModel):
    """Chat sem login: nada é gravado; o navegador envia as últimas perguntas para dar contexto."""
    conteudo: str = Field(min_length=1, max_length=4000)
    origem: Literal["texto", "audio"] = "texto"
    anteriores: list[Annotated[str, Field(max_length=4000)]] = Field(default_factory=list, max_length=6)


class RespostaChatPublicaOut(BaseModel):
    conteudo: str
    transcricao: str | None = None
    intencao: str
    servico_codigo: str | None
    fontes: list = []
    encaminhada_humano: bool
    alerta_seguranca: bool
    modo_geracao: str | None
    sugestoes: list[str] = []
    acoes: list[dict] = []


class MensagemOut(Orm):
    id: uuid.UUID
    papel: str
    conteudo: str
    origem: str
    intencao: str | None
    servico_codigo: str | None
    fontes: list | None
    encaminhada_humano: bool
    alerta_seguranca: bool
    modo_geracao: str | None
    criado_em: datetime


class TrocaOut(BaseModel):
    mensagem_usuario: MensagemOut
    resposta: MensagemOut
    sugestoes: list[str] = []
    acoes: list[dict] = []
    perfil: list[dict] = []  # memória do atendimento (rótulo + valor) para a interface exibir


# ---------------- relatórios
class RelatorioIn(BaseModel):
    titulo: str | None = Field(default=None, max_length=200)
    inicio: date | None = None
    fim: date | None = None
    categoria: str | None = None
    situacao: str | None = None


class RevisaoRelatorioIn(BaseModel):
    decisao: str = Field(pattern="^(aprovar|reprovar|solicitar_correcao|editar)$")
    justificativa: str = Field(min_length=5, max_length=3000)
    versao: int = Field(ge=1)
    texto_editado: str | None = Field(default=None, max_length=30000)


class RelatorioOut(Orm):
    id: uuid.UUID
    grupo_id: uuid.UUID
    versao: int
    titulo: str
    periodo_inicio: date | None
    periodo_fim: date | None
    filtros: dict
    texto: str
    indicadores_utilizados: list
    limitacoes: str
    situacao: str
    modelo: str
    versao_prompt: str
    hash_conteudo: str
    solicitado_por_id: uuid.UUID
    editado_por_id: uuid.UUID | None
    criado_em: datetime
    publicado_em: datetime | None
    snapshot_id: uuid.UUID


# ---------------- acervo
class AcervoOut(Orm):
    id: uuid.UUID
    identificador: str
    titulo: str
    orgao: str
    tipo_documental: str
    formato: str
    url: str | None
    data_publicacao: date | None
    data_acesso: date | None
    versao_rotulo: str | None
    situacao_vigencia: str
    servicos_relacionados: list[str]
    finalidade: str | None
    status_autorizacao: str
    contem_dados_pessoais: bool
    ativo: bool
    motivo_desativacao: str | None
    criado_em: datetime


class AcervoUpdate(BaseModel):
    situacao_vigencia: str | None = Field(default=None, pattern="^(vigente|revogado|substituido|historico|indeterminada)$")
    status_autorizacao: str | None = Field(default=None, pattern="^(autorizado|pendente|nao_autorizado)$")
    servicos_relacionados: list[str] | None = None
    finalidade: str | None = None


class DesativarIn(BaseModel):
    motivo: str = Field(min_length=5, max_length=500)
    excluir: bool = False
