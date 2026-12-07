"""Planejador de ações do Agente IA do painel (compatível com OpenCode / DeepSeek / OpenAI).

Traduz pedidos em linguagem natural do usuário em uma lista validada de ações
semânticas executáveis pelo Ghost Cursor no painel interativo, acompanhada de
uma resposta técnica fundamentada nos dados reais do projeto.
"""

from __future__ import annotations

import json
import os
import re
import unicodedata
import uuid
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Literal
from urllib.parse import urlparse

import httpx
from dotenv import load_dotenv
from pydantic import BaseModel, Field, ValidationError

PROJECT_ROOT = Path(__file__).resolve().parents[2]
load_dotenv(PROJECT_ROOT / ".env")

PRODES_JSON_PATH = PROJECT_ROOT / "front" / "public" / "data" / "prodes_amazonia_legal.json"
ESTBAN_JSON_PATH = PROJECT_ROOT / "front" / "public" / "data" / "estban_amazonia_legal.json"

VALID_UFS: dict[str, str] = {
    "AC": "Acre",
    "AL": "Alagoas",
    "AP": "Amapá",
    "AM": "Amazonas",
    "BA": "Bahia",
    "CE": "Ceará",
    "DF": "Distrito Federal",
    "ES": "Espírito Santo",
    "GO": "Goiás",
    "MA": "Maranhão",
    "MT": "Mato Grosso",
    "MS": "Mato Grosso do Sul",
    "MG": "Minas Gerais",
    "PA": "Pará",
    "PB": "Paraíba",
    "PR": "Paraná",
    "PE": "Pernambuco",
    "PI": "Piauí",
    "RJ": "Rio de Janeiro",
    "RN": "Rio Grande do Norte",
    "RS": "Rio Grande do Sul",
    "RO": "Rondônia",
    "RR": "Roraima",
    "SC": "Santa Catarina",
    "SP": "São Paulo",
    "SE": "Sergipe",
    "TO": "Tocantins",
}

AMAZONIA_LEGAL_UFS = {"AC", "AM", "AP", "MA", "MT", "PA", "RO", "RR", "TO"}

ActionName = Literal[
    "set_layer",
    "set_prodes_metric",
    "set_estban_metric",
    "set_bank_filter",
    "set_exposure_threshold",
    "select_state",
    "set_highlight_amazonia",
    "set_year",
    "play_timeline",
    "recenter",
]


class AgentStep(BaseModel):
    action: ActionName
    label: str = Field(min_length=1, max_length=90)
    layer: Literal["none", "prodes", "estban"] | None = None
    metric: Literal["inc", "acum", "pct", "saldo", "exposicao", "pctRural"] | None = None
    filter: Literal["todos", "publico", "privado"] | None = None
    threshold: Literal["gt0", "ge10", "ge50"] | None = None
    uf: str | None = None
    enabled: bool | None = None
    year: int | None = None
    startYear: int | None = None
    endYear: int | None = None
    speed: Literal[1, 2] | None = None


class AgentPlanResponse(BaseModel):
    mode: Literal["llm", "local"]
    model: str
    reply: str
    steps: list[AgentStep] = Field(default_factory=list)
    followUps: list[str] = Field(default_factory=list)


@dataclass(frozen=True)
class AIConfig:
    base_url: str
    api_key: str
    model: str

    @property
    def configured(self) -> bool:
        return bool(self.api_key and self.base_url)

    @property
    def host(self) -> str:
        return urlparse(self.base_url).netloc or self.base_url


def load_ai_config() -> AIConfig:
    load_dotenv(PROJECT_ROOT / ".env", override=True)
    base_url = (
        os.getenv("AI_API_BASE_URL")
        or os.getenv("OPENAI_BASE_URL")
        or "https://api.deepseek.com/v1"
    ).rstrip("/")
    api_key = (
        os.getenv("AI_API_KEY")
        or os.getenv("DEEPSEEK_API_KEY")
        or os.getenv("OPENAI_API_KEY")
        or ""
    ).strip()
    model = (os.getenv("AI_MODEL") or "deepseek-chat").strip()
    return AIConfig(base_url=base_url, api_key=api_key, model=model)


def _load_grounding_facts() -> str:
    """Lê números reais dos JSONs do painel para evitar alucinações do modelo."""
    lines: list[str] = []
    if PRODES_JSON_PATH.exists():
        try:
            prodes = json.loads(PRODES_JSON_PATH.read_text(encoding="utf-8"))
            ann = prodes.get("annualTotals", {})
            serie_inc = ", ".join(
                f"{y}: {ann[y]['inc']} km²"
                for y in sorted(ann.keys())
                if ann[y].get("inc") is not None
            )
            lines.append(
                f"- PRODES Amazônia Legal (772 mun., todos os biomas na AL): incremento anual {serie_inc}."
            )
        except Exception:
            pass

    if ESTBAN_JSON_PATH.exists():
        try:
            estban = json.loads(ESTBAN_JSON_PATH.read_text(encoding="utf-8"))
            ann = estban.get("annualSummary", {})
            s13 = ann.get("2013", {})
            s23 = ann.get("2023", {})
            if s13 and s23:
                exp10_pct = (
                    round(100.0 * s23["expGe10Mi"] / s23["ruralMi"], 1)
                    if s23.get("ruralMi") and s23.get("expGe10Mi") is not None
                    else None
                )
                exp50_pct = (
                    round(100.0 * s23["expGe50Mi"] / s23["ruralMi"], 1)
                    if s23.get("ruralMi") and s23.get("expGe50Mi") is not None
                    else None
                )
                lines.append(
                    f"- ESTBAN Amazônia Legal (fechamento dez., estoque nominal na agência): "
                    f"2013 = R$ {s13['ruralMi']/1000:.2f} bi ({s13['munsRural']} mun.), "
                    f"2023 = R$ {s23['ruralMi']/1000:.2f} bi ({s23['munsRural']}/772 mun., {s23['agencias']} agências, "
                    f"{s23['pctRural']}% da carteira). "
                    f"Em 2023: exposição >=10 km² = {exp10_pct}%, >=50 km² = {exp50_pct}%. "
                    f"Na série 2014-2023: >0 km² = 97,0%, >=10 km² = 46,8%, >=50 km² = 12,4%. "
                    f"Bancos públicos ~88% (BB, BASA, Caixa, BNB) e privados ~12% (Rabobank, Bradesco, Santander); "
                    f"cooperativas singulares não constam na ESTBAN Doc. 4500."
                )
        except Exception:
            pass

    lines.append(
        "- Referência CPI (2024): 36% do crédito subsidiado com CAR (2020-2024) em imóveis com desmatamento "
        "PRODES 2009-2023 (nível imóvel CAR, diferente de estoque municipal na agência ESTBAN)."
    )
    return "\n".join(lines)


GROUNDING_FACTS = _load_grounding_facts()

SYSTEM_PROMPT = f"""Você é o Agente Analítico da Plataforma de Monitoramento de Crédito Rural e Desmatamento na Amazônia Legal (2013–2023).
Seu papel é operar o painel interativo de forma visível (o front-end moverá um cursor animado para executar cada ação que você planejar) e responder de forma sóbria, técnica, concisa e auditável em português do Brasil.

### Dados reais verificados da plataforma (use apenas estes números; nunca invente estatísticas):
{GROUNDING_FACTS}

### Ações válidas que você pode retornar em `steps` (em ordem lógica de execução):
1. {{"action": "set_highlight_amazonia", "enabled": true|false, "label": "Destacar Amazônia Legal"}}
2. {{"action": "set_layer", "layer": "prodes"|"estban"|"none", "label": "Ativar Desmatamento PRODES"}}
3. {{"action": "set_prodes_metric", "metric": "inc"|"acum"|"pct", "label": "Selecionar incremento anual"}}
   - Use apenas quando a camada ativa for "prodes". `inc` = 2014–2023; `acum` e `pct` = 2013–2023.
4. {{"action": "set_estban_metric", "metric": "saldo"|"exposicao"|"pctRural", "label": "Selecionar Exposição × PRODES"}}
   - Use apenas quando a camada ativa for "estban". `exposicao` = 2014–2023; `saldo` e `pctRural` = 2013–2023.
5. {{"action": "set_bank_filter", "filter": "todos"|"publico"|"privado", "label": "Filtrar bancos privados"}}
   - Use apenas na camada "estban" (para `saldo` ou `exposicao`).
6. {{"action": "set_exposure_threshold", "threshold": "gt0"|"ge10"|"ge50", "label": "Aplicar limiar ≥ 50 km²"}}
   - Use apenas na camada "estban" com métrica `exposicao`.
7. {{"action": "select_state", "uf": "PA"|"MT"|"MA"|...|null, "label": "Aproximar no Pará (PA)"}}
   - Sigla de 2 letras de uma UF brasileira, ou `null` para visão da Amazônia Legal / Brasil.
8. {{"action": "set_year", "year": 2013..2023, "label": "Selecionar ano 2022"}}
   - Use apenas com camada "prodes" ou "estban" ativa.
9. {{"action": "play_timeline", "startYear": 2014, "endYear": 2023, "speed": 1|2, "label": "Reproduzir evolução 2014–2023"}}
   - Use quando o usuário pedir "evolução", "ao longo do tempo", "animação" ou "play".
10. {{"action": "recenter", "label": "Centralizar mapa"}}

### Regras obrigatórias:
- Responda EXCLUSIVAMENTE com um objeto JSON válido (sem markdown extra fora do JSON) no formato:
  {{
    "steps": [ ... ],
    "reply": "Explicação concisa (2 a 4 frases) sobre o que foi configurado e a leitura analítica honesta (lembrando que exposição municipal ≠ causalidade).",
    "followUps": ["Sugestão curta 1", "Sugestão curta 2"]
  }}
- Retorne no máximo 6 passos em `steps`, sempre na ordem correta: primeiro `set_layer`, depois métrica/filtros, depois `select_state`, depois `set_year` ou `play_timeline`.
- Se o usuário fizer uma pergunta puramente conceitual (ex.: diferença entre ESTBAN e CPI, ou o que é incremento anual), retorne `"steps": []` e responda tecnicamente em `reply`.
- Se o usuário pedir dados que ainda não estão no painel (ex.: embargos IBAMA por imóvel CAR), explique a limitação honestamente e proponha a visualização mais próxima disponível.
"""


def _strip_accents(text: str) -> str:
    return "".join(
        ch for ch in unicodedata.normalize("NFD", text.lower()) if unicodedata.category(ch) != "Mn"
    )


def _sanitize_steps(raw_steps: list[dict[str, Any]]) -> list[AgentStep]:
    clean: list[AgentStep] = []
    for raw in raw_steps[:8]:
        if not isinstance(raw, dict):
            continue
        item = dict(raw)
        if item.get("action") == "select_state" and item.get("uf") is not None:
            uf = str(item["uf"]).strip().upper()
            item["uf"] = uf if uf in VALID_UFS else None
        if item.get("year") is not None:
            try:
                y = int(item["year"])
                item["year"] = max(2013, min(2023, y))
            except (TypeError, ValueError):
                item["year"] = None
        if item.get("startYear") is not None:
            try:
                item["startYear"] = max(2013, min(2023, int(item["startYear"])))
            except (TypeError, ValueError):
                item["startYear"] = None
        if item.get("endYear") is not None:
            try:
                item["endYear"] = max(2013, min(2023, int(item["endYear"])))
            except (TypeError, ValueError):
                item["endYear"] = None
        try:
            clean.append(AgentStep.model_validate(item))
        except ValidationError:
            continue
    return clean


def _extract_json_object(content: str) -> dict[str, Any]:
    text = content.strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text)
        text = re.sub(r"\s*```$", "", text)
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        match = re.search(r"\{.*\}", text, flags=re.DOTALL)
        if not match:
            raise ValueError("Resposta do modelo não contém JSON válido.")
        return json.loads(match.group(0))


def _detect_uf(norm_msg: str) -> str | None:
    # Primeiro busca nome completo do estado (sem acentos)
    for uf, name in VALID_UFS.items():
        if re.search(rf"\b{re.escape(_strip_accents(name))}\b", norm_msg):
            return uf
    # Depois busca sigla explícita em maiúscula ou isolada para UFs da Amazônia Legal + principais
    for uf in VALID_UFS:
        if uf in {"PA", "MT", "MA", "AM", "RO", "AC", "AP", "RR", "TO", "SP", "MG", "RJ", "BA", "GO", "RS", "PR", "SC", "CE", "PE"}:
            if re.search(rf"\b{uf.lower()}\b", norm_msg):
                # Evita falso positivo de preposições comuns ("em", "de", "da", "do", "se", "al", "ma" vs "mais")
                if uf in {"PA", "MT", "AM", "RO", "AC", "AP", "RR", "TO", "SP", "MG", "RJ", "BA", "GO", "RS", "PR", "SC", "CE", "PE"}:
                    return uf
    return None


def plan_local_fallback(message: str, state: dict[str, Any]) -> AgentPlanResponse:
    """Planejador determinístico local em português (usado sem API key ou como fallback)."""
    norm = _strip_accents(message)
    steps: list[AgentStep] = []

    wants_prodes = any(k in norm for k in ("prodes", "desmat", "corte raso", "florest"))
    wants_estban = any(
        k in norm for k in ("estban", "credito", "banco", "agencia", "expos", "carteira", "financi")
    )
    wants_exposure = any(k in norm for k in ("expos", "cruz", "limiar", "sensibil"))
    wants_play = any(k in norm for k in ("evoluc", "play", "anim", "ao longo", "simula", "video"))
    wants_reset = any(k in norm for k in ("brasil todo", "todos os estados", "limpar", "reset"))

    uf = _detect_uf(norm)
    years_found = [int(y) for y in re.findall(r"\b(201[3-9]|202[0-3])\b", norm)]
    target_year = years_found[-1] if years_found else None
    start_year = years_found[0] if len(years_found) >= 2 else None

    if wants_reset:
        steps.append(AgentStep(action="set_layer", layer="none", label="Limpar camadas temáticas"))
        steps.append(AgentStep(action="select_state", uf=None, label="Voltar à visão geral"))
        steps.append(
            AgentStep(
                action="set_highlight_amazonia",
                enabled=False,
                label="Exibir Brasil (27 UFs)",
            )
        )
        return AgentPlanResponse(
            mode="local",
            model="local-parser",
            reply="Restaurei o mapa para a visão completa do Brasil (27 UFs) sem camadas temáticas ativas.",
            steps=steps,
            followUps=[
                "Mostrar exposição do crédito rural (≥ 50 km²) no Pará em 2022",
                "Evolução do desmatamento PRODES (2014–2023) em Mato Grosso",
            ],
        )

    # Decide camada
    layer: Literal["prodes", "estban", "none"] = state.get("activeLayer", "none")
    if wants_estban or wants_exposure:
        layer = "estban"
        steps.append(
            AgentStep(
                action="set_layer",
                layer="estban",
                label="Ativar Crédito Rural · ESTBAN",
            )
        )
        if wants_exposure:
            steps.append(
                AgentStep(
                    action="set_estban_metric",
                    metric="exposicao",
                    label="Selecionar Exposição × PRODES",
                )
            )
            if "50" in norm or "critico" in norm or "severo" in norm:
                steps.append(
                    AgentStep(
                        action="set_exposure_threshold",
                        threshold="ge50",
                        label="Aplicar limiar ≥ 50 km²",
                    )
                )
            elif "> 0" in norm or ">0" in norm or "qualquer" in norm or "amplo" in norm:
                steps.append(
                    AgentStep(
                        action="set_exposure_threshold",
                        threshold="gt0",
                        label="Aplicar limiar > 0 km²",
                    )
                )
            else:
                steps.append(
                    AgentStep(
                        action="set_exposure_threshold",
                        threshold="ge10",
                        label="Aplicar limiar ≥ 10 km²",
                    )
                )
        elif "carteira" in norm or "%" in norm or "participacao" in norm:
            steps.append(
                AgentStep(
                    action="set_estban_metric",
                    metric="pctRural",
                    label="Selecionar % Rural na Carteira",
                )
            )
        else:
            steps.append(
                AgentStep(
                    action="set_estban_metric",
                    metric="saldo",
                    label="Selecionar Saldo de Crédito Rural",
                )
            )

        if "privad" in norm:
            steps.append(
                AgentStep(
                    action="set_bank_filter",
                    filter="privado",
                    label="Filtrar Bancos Privados",
                )
            )
        elif "public" in norm:
            steps.append(
                AgentStep(
                    action="set_bank_filter",
                    filter="publico",
                    label="Filtrar Bancos Públicos",
                )
            )
        else:
            steps.append(
                AgentStep(
                    action="set_bank_filter",
                    filter="todos",
                    label="Considerar todos os bancos",
                )
            )
    elif wants_prodes:
        layer = "prodes"
        steps.append(
            AgentStep(
                action="set_layer",
                layer="prodes",
                label="Ativar Desmatamento · PRODES",
            )
        )
        if "acumulad" in norm or "estoque" in norm:
            steps.append(
                AgentStep(
                    action="set_prodes_metric",
                    metric="acum",
                    label="Selecionar Desmatamento acumulado",
                )
            )
        elif "%" in norm or "percent" in norm or "proporc" in norm or "area" in norm:
            steps.append(
                AgentStep(
                    action="set_prodes_metric",
                    metric="pct",
                    label="Selecionar % da área desmatada",
                )
            )
        else:
            steps.append(
                AgentStep(
                    action="set_prodes_metric",
                    metric="inc",
                    label="Selecionar Incremento anual",
                )
            )

    if uf:
        steps.append(
            AgentStep(
                action="select_state",
                uf=uf,
                label=f"Aproximar em {VALID_UFS[uf]} ({uf})",
            )
        )
    elif "amazonia" in norm:
        steps.append(
            AgentStep(
                action="set_highlight_amazonia",
                enabled=True,
                label="Enquadrar Amazônia Legal (9 UFs)",
            )
        )
        steps.append(AgentStep(action="select_state", uf=None, label="Ver 9 estados da Amazônia Legal"))

    if layer in ("prodes", "estban"):
        if wants_play:
            steps.append(
                AgentStep(
                    action="play_timeline",
                    startYear=start_year or 2014,
                    endYear=target_year or 2023,
                    speed=2,
                    label=f"Reproduzir evolução {start_year or 2014}–{target_year or 2023}",
                )
            )
        elif target_year is not None:
            steps.append(
                AgentStep(
                    action="set_year",
                    year=target_year,
                    label=f"Selecionar ano {target_year}",
                )
            )

    if not steps:
        return AgentPlanResponse(
            mode="local",
            model="local-parser",
            reply=(
                "Posso operar o mapa para explorar desmatamento (PRODES 2013–2023), crédito rural por "
                "agência (ESTBAN), exposição ao desmatamento por limiar (>0, ≥10, ≥50 km²) e filtros "
                "por estado ou tipo de banco. Experimente uma das sugestões abaixo."
            ),
            steps=[],
            followUps=[
                "Mostrar exposição do crédito rural (≥ 50 km²) no Pará em 2022",
                "Evolução do desmatamento PRODES (2014–2023) em Mato Grosso",
                "Comparar bancos privados na Amazônia Legal em 2023",
            ],
        )

    scope_desc = f"{VALID_UFS[uf]} ({uf})" if uf else "a Amazônia Legal"
    reply = (
        f"Configurei o painel para {scope_desc} conforme solicitado. "
        "Os números atualizados na barra lateral e no resumo abaixo refletem os dados oficiais "
        "(lembrando que indicadores municipais medem exposição territorial, não causalidade)."
    )
    return AgentPlanResponse(
        mode="local",
        model="local-parser",
        reply=reply,
        steps=steps,
        followUps=[
            "Testar sensibilidade com limiar ≥ 50 km²",
            "Reproduzir evolução temporal de 2014 a 2023",
        ],
    )


_FALLBACK_SESSION_ID = f"ses_{uuid.uuid4().hex[:16]}"


async def generate_agent_plan(
    message: str,
    state: dict[str, Any],
    history: list[dict[str, str]] | None = None,
    session_id: str | None = None,
) -> AgentPlanResponse:
    """Gera plano de ações via API OpenAI-compatível (OpenCode/DeepSeek) com fallback local."""
    cfg = load_ai_config()
    if not cfg.configured:
        return plan_local_fallback(message, state)

    messages: list[dict[str, str]] = [{"role": "system", "content": SYSTEM_PROMPT}]
    for turn in (history or [])[-6:]:
        role = turn.get("role")
        content = turn.get("content")
        if role in ("user", "assistant") and content:
            messages.append({"role": role, "content": str(content)[:1200]})

    state_summary = json.dumps(state, ensure_ascii=False)
    messages.append(
        {
            "role": "user",
            "content": (
                f"Estado atual do painel: {state_summary}\n\n"
                f"Solicitação do usuário: {message}"
            ),
        }
    )

    url = f"{cfg.base_url}/chat/completions"
    headers = {
        "Authorization": f"Bearer {cfg.api_key}",
        "Content-Type": "application/json",
    }
    if "opencode.ai" in cfg.host:
        clean_sid = (session_id or "").strip() or _FALLBACK_SESSION_ID
        headers["x-opencode-session"] = clean_sid
    payload: dict[str, Any] = {
        "model": cfg.model,
        "messages": messages,
        "temperature": 0.15,
        "max_tokens": 700,
        "response_format": {"type": "json_object"},
    }

    async with httpx.AsyncClient(timeout=35.0) as client:
        resp = await client.post(url, headers=headers, json=payload)
        # Alguns gateways não aceitam response_format; tenta novamente sem esse campo se 400
        if resp.status_code == 400 and "response_format" in payload:
            payload.pop("response_format", None)
            resp = await client.post(url, headers=headers, json=payload)

        if resp.status_code != 200:
            raise RuntimeError(
                f"Gateway IA retornou HTTP {resp.status_code}: {resp.text[:250]}"
            )

        body = resp.json()
        raw_content = body["choices"][0]["message"]["content"]

    parsed = _extract_json_object(raw_content)
    steps = _sanitize_steps(parsed.get("steps", []))
    reply = str(parsed.get("reply", "")).strip() or "Visualização atualizada no painel."
    follow_ups = [
        str(s).strip()
        for s in (parsed.get("followUps") or [])[:3]
        if isinstance(s, str) and s.strip()
    ]

    return AgentPlanResponse(
        mode="llm",
        model=cfg.model,
        reply=reply,
        steps=steps,
        followUps=follow_ups,
    )
