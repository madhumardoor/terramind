"""
TerraMind AI - Agent Test
Run from terramind root with .venv active:
    cd backend
    python ..\scripts\test_agent.py
"""

import sys
from pathlib import Path

backend_dir = Path(__file__).resolve().parent.parent / "backend"
sys.path.insert(0, str(backend_dir))

from app.core.logging_config import setup_logging
setup_logging(log_level="INFO")

from app.engines.agentic.agent import TerraMindAgent

print("\n" + "="*60)
print("TerraMind AI - Autonomous Agent Test")
print("="*60)

agent = TerraMindAgent()

queries = [
    "What is the current vegetation health in Bengaluru based on satellite data?",
    "How many hospitals are within 5km of Bengaluru city centre?",
]

for query in queries:
    print(f"\nQuery: {query}")
    print("-" * 50)

    result = agent.run(query)

    print(f"\nSteps taken ({result['total_steps']}):")
    for step in result["steps"]:
        print(f"  → {step}")

    print(f"\nTools called:")
    for tc in result["tool_calls"]:
        print(f"  → {tc['tool']}({tc['args']})")

    print(f"\nAnswer:\n{result['answer']}")
    print("="*60)