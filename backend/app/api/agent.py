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

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from typing import Optional

from app.core.logging_config import get_logger

logger = get_logger(__name__)
router = APIRouter(prefix="/agent", tags=["Agent"])


class AgentQueryRequest(BaseModel):
    query: str = Field(
    description="Natural language question for the agent",
    json_schema_extra={"example": "What is the vegetation health in Bengaluru and what are the agricultural risks?"},
)
    max_steps: int = Field(
        default=10,
        ge=1,
        le=20,
        description="Maximum reasoning steps (1-20)",
    )


class AgentQueryResponse(BaseModel):
    query:       str
    answer:      str
    steps:       list[str]
    tool_calls:  list[dict]
    total_steps: int
    status:      str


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
    tools = []
    for t in TERRAMIND_TOOLS:
        tools.append({
            "name":        t.name,
            "description": t.description,
        })
    return {"total": len(tools), "tools": tools}


@router.post("/query", response_model=AgentQueryResponse)
async def query_agent(request: AgentQueryRequest) -> AgentQueryResponse:
    """
    Send a natural language question to the TerraMind AI agent.

    The agent will:
    1. Reason about which tools to call
    2. Call tools to gather real data
    3. Synthesise a grounded answer with citations

    This endpoint may take 15-60 seconds depending on
    how many tools the agent needs to call and Gemini response time.

    Example queries:
    - "What is the vegetation health in Bengaluru?"
    - "How many hospitals are within 5km of city centre?"
    - "Analyse agricultural conditions and assess crop risk"
    - "What weather patterns could affect farming in Bengaluru?"
    """
    logger.info(f"Agent query received: {request.query!r}")

    try:
        from app.engines.agentic.agent import TerraMindAgent
        agent  = TerraMindAgent()
        result = agent.run(
            query=request.query,
            max_steps=request.max_steps,
        )

        return AgentQueryResponse(
            query=result["query"],
            answer=result["answer"],
            steps=result["steps"],
            tool_calls=result["tool_calls"],
            total_steps=result["total_steps"],
            status="success",
        )

    except Exception as e:
        logger.error(f"Agent query failed: {e}")
        raise HTTPException(
            status_code=500,
            detail=f"Agent error: {str(e)}",
        )