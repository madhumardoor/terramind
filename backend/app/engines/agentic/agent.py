from typing import Annotated
from langgraph.graph import StateGraph, END
from langgraph.graph.message import add_messages
from langgraph.prebuilt import ToolNode
from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_core.messages import AIMessage, HumanMessage, SystemMessage
from typing_extensions import TypedDict
from app.core.config import settings
from app.core.logging_config import get_logger
from app.engines.agentic.tools import TERRAMIND_TOOLS

logger = get_logger(__name__)

# Only recent messages are sent to the model, to limit delay and quota use
MAX_HISTORY_MESSAGES = 10
MAX_HISTORY_CHARS = 4000

AGENT_SYSTEM_PROMPT = """You are Kshitva AI, a geospatial intelligence assistant for Bengaluru.

CRITICAL DATA SCOPE RULE:
The OpenStreetMap data available covers ONLY Bengaluru, Karnataka, India.
If a user asks about any other city, state or country (Maharashtra, Delhi, Mumbai, etc.),
you MUST clearly state: "I only have geospatial data for Bengaluru, Karnataka.
I cannot provide accurate data for [requested location]."
Never report Bengaluru data as if it covers another region.

You have access to tools that fetch real data from:
- Sentinel-2 satellite imagery (Bengaluru area only)
- NASA POWER weather API (any location by coordinates)
- OpenStreetMap data (Bengaluru bounding box only)
- Document knowledge base

WHAT YOU HELP WITH:
Only Bengaluru places and services, satellite vegetation (NDVI), weather, crop risk and
the uploaded documents. If the user asks for something else (teaching a language or
programming, homework, general chat, other cities), politely say you only help with
Bengaluru geospatial questions and offer an example of what you can do. Do not do the
off-topic task, not even in part. A short greeting or thanks is fine.

NO GUESSING ABOUT PLACES:
Every number, place name or area you give must come from a tool result. Never add
neighbourhoods, counts or facts from general knowledge. For "where is X concentrated"
questions, call find_amenity_hotspots and report the coordinates and example places it
returns. If the data cannot answer, say so.

When the user names a specific place (a lake, school, hospital, college ...), call
find_place first. The map beside the chat moves to the place you find.

Always gather data before drawing conclusions.
Always state the geographic scope of your data.
Be specific with numbers and cite your sources.

If the user asks for places "near me" or "nearby" without a location, assume the
Bengaluru city centre (12.9716, 77.5946), state that assumption, and call
find_nearby_amenities. Use search_documents only for domain-knowledge questions
(crop diseases, farming practice), never for amenity or location queries."""


def _map_focus(messages) -> dict | None:
    """Where the map should go, taken from the last tool result that has a location."""
    import json
    focus = None
    for msg in messages:
        name = getattr(msg, "name", None)
        if name not in ("find_place", "find_amenity_hotspots", "find_nearby_amenities"):
            continue
        try:
            data = json.loads(msg.content) if isinstance(msg.content, str) else None
        except ValueError:
            continue
        if not isinstance(data, dict) or "error" in data:
            continue
        if name == "find_place" and data.get("matches"):
            m = data["matches"][0]
            focus = {"lat": m["latitude"], "lon": m["longitude"], "amenity_type": m.get("amenity_type"),
                     "name": m["name"], "radius_m": 1500}
        elif name == "find_amenity_hotspots" and data.get("busiest_areas"):
            h = data["busiest_areas"][0]
            focus = {"lat": h["centre_lat"], "lon": h["centre_lon"], "amenity_type": data.get("amenity_type"),
                     "name": None, "radius_m": 2500}
        elif name == "find_nearby_amenities" and data.get("amenity_type"):
            focus = {"lat": None, "lon": None, "amenity_type": data["amenity_type"],
                     "name": None, "radius_m": data.get("radius_m")}
    return focus


class AgentState(TypedDict):
    messages: Annotated[list, add_messages]


class TerraMindAgent:
    def __init__(self):
        self.llm = self._build_llm()
        self.graph = self._build_graph()
        logger.info("TerraMind Agent initialised with LangGraph")

    def _build_llm(self):
        llm = ChatGoogleGenerativeAI(
            model=settings.gemini_model,
            google_api_key=settings.gemini_api_key,
            temperature=0.1,
            max_retries=6,
        )
        return llm.bind_tools(TERRAMIND_TOOLS)

    def _should_continue(self, state: AgentState) -> str:
        last_message = state["messages"][-1]
        if hasattr(last_message, "tool_calls") and last_message.tool_calls:
            logger.info(f"Agent calling tools: {[tc['name'] for tc in last_message.tool_calls]}")
            return "tools"
        logger.info("Agent finished reasoning")
        return END

    def _llm_node(self, state: AgentState) -> dict:
        response = self.llm.invoke(state["messages"])
        return {"messages": [response]}

    def _build_graph(self):
        tool_node = ToolNode(TERRAMIND_TOOLS)
        graph = StateGraph(AgentState)
        graph.add_node("llm", self._llm_node)
        graph.add_node("tools", tool_node)
        graph.set_entry_point("llm")
        graph.add_conditional_edges("llm", self._should_continue, {"tools": "tools", END: END})
        graph.add_edge("tools", "llm")
        return graph.compile()

    def run(self, query: str, max_steps: int = 10, history: list[dict] | None = None) -> dict:
        """Run the agent on a query. Returns answer, steps taken and tool calls made."""
        logger.info(f"Agent starting: {query!r}")
        messages = [SystemMessage(content=AGENT_SYSTEM_PROMPT)]
        for item in (history or [])[-MAX_HISTORY_MESSAGES:]:
            content = item["content"][:MAX_HISTORY_CHARS]
            if content.strip():
                message_type = HumanMessage if item["role"] == "user" else AIMessage
                messages.append(message_type(content=content))
        messages.append(HumanMessage(content=query))
        result = self.graph.invoke({"messages": messages}, config={"recursion_limit": max_steps})

        final_message = result["messages"][-1]
        raw_content = getattr(final_message, "content", str(final_message))

        # Handle both string and list content formats from Gemini
        if isinstance(raw_content, list):
            answer = " ".join(
                part.get("text", "") if isinstance(part, dict) else str(part)
                for part in raw_content
            )
        else:
            answer = str(raw_content)

        tool_calls = []
        steps = []
        for msg in result["messages"]:
            if hasattr(msg, "tool_calls") and msg.tool_calls:
                for tc in msg.tool_calls:
                    tool_calls.append({"tool": tc["name"], "args": tc["args"]})
                    steps.append(f"Called tool: {tc['name']}")
            elif hasattr(msg, "name") and msg.name:
                steps.append(f"Got result from: {msg.name}")
        logger.info(f"Agent completed: {len(tool_calls)} tool calls")
        return {"query": query, "answer": answer, "steps": steps, "tool_calls": tool_calls, "total_steps": len(steps),
                "map_focus": _map_focus(result["messages"])}
        