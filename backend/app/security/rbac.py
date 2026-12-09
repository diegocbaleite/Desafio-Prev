"""Perfis e permissões (RBAC). A matriz é a fonte única de verdade; o banco é semeado a partir dela.

Regra de projeto: nenhuma permissão é decidida pelo modelo de linguagem; o ADMINISTRADOR não
recebe permissões de aprovação individual nem gerencial (não pode contornar a revisão humana).
"""

from __future__ import annotations

from enum import StrEnum


class Perfil(StrEnum):
    CIDADAO = "CIDADAO"
    ANALISTA = "ANALISTA"
    REVISOR = "REVISOR"
    GESTOR = "GESTOR"
    ADMINISTRADOR = "ADMINISTRADOR"


class P(StrEnum):
    SOLICITACAO_CRIAR = "solicitacao:criar"
    SOLICITACAO_LER_PROPRIA = "solicitacao:ler_propria"
    SOLICITACAO_LER_ATRIBUIDA = "solicitacao:ler_atribuida"
    SOLICITACAO_LER_TODAS = "solicitacao:ler_todas"
    SOLICITACAO_COMPLEMENTAR = "solicitacao:complementar"
    SOLICITACAO_ATRIBUIR = "solicitacao:atribuir"
    SOLICITACAO_REPROCESSAR = "solicitacao:reprocessar"
    DADOS_CORRIGIR = "dados:corrigir"
    MINUTA_EDITAR = "minuta:editar"
    MINUTA_LER = "minuta:ler"
    REVISAO_INDIVIDUAL_DECIDIR = "revisao_individual:decidir"
    CHAT_USAR = "chat:usar"
    DASHBOARD_VER = "dashboard:ver"
    RELATORIO_SOLICITAR = "relatorio:solicitar"
    RELATORIO_LER = "relatorio:ler"
    RELATORIO_REVISAR = "relatorio:revisar"
    USUARIO_GERENCIAR = "usuario:gerenciar"
    SERVICO_CONFIGURAR = "servico:configurar"
    ACERVO_GERENCIAR = "acervo:gerenciar"
    ACERVO_LER = "acervo:ler"
    IA_ADMINISTRAR = "ia:administrar"
    AUDITORIA_LER = "auditoria:ler"
    PROCESSAMENTO_MONITORAR = "processamento:monitorar"
    PARAMETROS_CONFIGURAR = "parametros:configurar"


MATRIZ: dict[Perfil, set[P]] = {
    Perfil.CIDADAO: {P.SOLICITACAO_CRIAR, P.SOLICITACAO_LER_PROPRIA, P.SOLICITACAO_COMPLEMENTAR, P.CHAT_USAR},
    Perfil.ANALISTA: {P.SOLICITACAO_LER_ATRIBUIDA, P.SOLICITACAO_REPROCESSAR, P.DADOS_CORRIGIR, P.MINUTA_EDITAR,
                      P.MINUTA_LER, P.ACERVO_LER, P.CHAT_USAR, P.SOLICITACAO_ATRIBUIR},
    Perfil.REVISOR: {P.SOLICITACAO_LER_TODAS, P.MINUTA_LER, P.MINUTA_EDITAR, P.REVISAO_INDIVIDUAL_DECIDIR,
                     P.ACERVO_LER, P.RELATORIO_LER, P.RELATORIO_REVISAR, P.CHAT_USAR},
    Perfil.GESTOR: {P.DASHBOARD_VER, P.RELATORIO_SOLICITAR, P.RELATORIO_LER, P.CHAT_USAR},
    Perfil.ADMINISTRADOR: {P.USUARIO_GERENCIAR, P.SERVICO_CONFIGURAR, P.ACERVO_GERENCIAR, P.ACERVO_LER,
                           P.IA_ADMINISTRAR, P.AUDITORIA_LER, P.PROCESSAMENTO_MONITORAR, P.PARAMETROS_CONFIGURAR,
                           P.DASHBOARD_VER},
}

DESCRICOES_PERFIS = {
    Perfil.CIDADAO: "Cidadão (servidor, aposentado, pensionista, dependente ou responsável legal)",
    Perfil.ANALISTA: "Analista previdenciário",
    Perfil.REVISOR: "Revisor responsável pela decisão humana",
    Perfil.GESTOR: "Gestor (indicadores e relatórios)",
    Perfil.ADMINISTRADOR: "Administrador da plataforma",
}

# Permissões que JAMAIS podem ser concedidas ao administrador (segregação de funções).
PROIBIDAS_ADMIN = {P.REVISAO_INDIVIDUAL_DECIDIR, P.RELATORIO_REVISAR}
assert not (MATRIZ[Perfil.ADMINISTRADOR] & PROIBIDAS_ADMIN)


def permissoes_de(perfis: list[str] | set[str]) -> set[str]:
    resultado: set[str] = set()
    for p in perfis:
        try:
            resultado |= {str(x) for x in MATRIZ[Perfil(p)]}
        except ValueError:
            continue
    return resultado
