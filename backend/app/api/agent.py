"""
TerraMind AI - Agent API Endpoint
------------------------------------
Exposes the LangGraph autonomous agent as a REST endpoint.

Endpoints
---------
POST /agent/query
    Send a natural language question to the TerraMind AI agent.
    The agent autonomously selects tools, gathers real data,
    and returns a grounded answer with citations.

GET /agent/tools
    List all tools available to the agent.

GET /agent/health
    Check agent availability.
"""

from typing import Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.core.chat_memory import load_history, save_turn
from app.core.logging_config import get_logger

logger = get_logger(__name__)
router = APIRouter(prefix="/agent", tags=["Agent"])

# The agent is built once and reused across requests
_agent = None


def get_agent():
    """Build the LangGraph agent on first use, then reuse it."""
    global _agent
    if _agent is None:
        from app.engines.agentic.agent import TerraMindAgent
        _agent = TerraMindAgent()
    return _agent


class ChatMessage(BaseModel):
    role:    Literal["user", "assistant"]
    content: str


class AgentQueryRequest(BaseModel):
    query: str = Field(
        description="Natural language question for the agent",
        json_schema_extra={
            "example": "What is the vegetation health in Bengaluru and what are the agricultural risks?"
        },
    )
    max_steps: int = Field(
        default=10,
        ge=1,
        le=20,
        description="Maximum reasoning steps (1-20)",
    )
    history: list[ChatMessage] = Field(
        default_factory=list,
        description="Earlier messages in this chat, oldest first",
    )
    session_id: str | None = Field(
        default=None,
        pattern=r"^[A-Za-z0-9_-]{16,64}$",
        description="Random chat ID. Earlier messages are then kept in Redis",
    )


class AgentQueryResponse(BaseModel):
    query:       str
    answer:      str
    steps:       list[str]
    tool_calls:  list[dict]
    total_steps: int
    status:      str
    map_focus:   dict | None = None


@router.get("/health")
async def agent_health() -> dict:
    """Check agent availability and list available tools."""
    from app.engines.agentic.tools import TERRAMIND_TOOLS
    return {
        "status":          "ready",
        "available_tools": [t.name for t in TERRAMIND_TOOLS],
        "tool_count":      len(TERRAMIND_TOOLS),
        "model":           "gemini-3.1-flash-lite via LangGraph",
    }


@router.get("/tools")
async def list_tools() -> dict:
    """List all tools available to the agent with their descriptions."""
    from app.engines.agentic.tools import TERRAMIND_TOOLS
    tools = [{"name": t.name, "description": t.description} for t in TERRAMIND_TOOLS]
    return {"total": len(tools), "tools": tools}


@router.post("/query", response_model=AgentQueryResponse)
def query_agent(request: AgentQueryRequest) -> AgentQueryResponse:
    """
    Send a natural language question to the TerraMind AI agent.

    The agent will:
    1. Reason about which tools to call
    2. Call tools to gather real data
    3. Synthesise a grounded answer with citations

    This endpoint may take 15-60 seconds depending on
    how many tools the agent needs to call and Gemini response time.
    """
    logger.info(f"Agent query received: {request.query!r}")

    try:
        agent = get_agent()
        history = [message.model_dump() for message in request.history]
        if request.session_id:
            history = load_history(request.session_id) or history

        result = agent.run(
            query=request.query,
            max_steps=request.max_steps,
            history=history,
        )

        if request.session_id:
            save_turn(request.session_id, request.query, result["answer"])

        return AgentQueryResponse(
            query=result["query"],
            answer=result["answer"],
            steps=result["steps"],
            tool_calls=result["tool_calls"],
            total_steps=result["total_steps"],
            status="success",
            map_focus=result.get("map_focus"),
        )

    except Exception as e:
        logger.error(f"Agent query failed: {e}")
        raise HTTPException(
            status_code=500,
            detail=f"Agent error: {str(e)}",
        )
