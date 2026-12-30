"""Python 3.10+. Send the five fictional orders to the keyless MCP tool."""
import json
from pathlib import Path
from urllib.request import Request, urlopen


def preview():
    plan = Path(__file__).resolve().parents[1] / "skills/figgo-routing/scripts/plan.json"
    sample = json.loads(plan.read_text(encoding="utf-8"))
    args = {
        "depots": [d["start"] for d in sample["drivers"]],
        "firstPercent": sample["drivers"][0]["percent"],
        "stops": [
            {k: order[k] for k in ("pickup", "delivery") if k in order}
            for order in sample["orders"]
        ],
    }
    payload = {
        "jsonrpc": "2.0",
        "id": 1,
        "method": "tools/call",
        "params": {"name": "preview_routes", "arguments": args},
    }
    request = Request(
        "https://routing.figgoapp.com/mcp",
        data=json.dumps(payload).encode(),
        headers={"Content-Type": "application/json", "Accept": "application/json, text/event-stream"},
    )
    with urlopen(request, timeout=15) as response:
        result = json.load(response)["result"]["structuredContent"]
    routes = result["routes"]
    assert [r["orders"] for r in routes] == [3, 2]
    deliveries = [v["order"] for r in routes for v in r["visits"] if v["kind"] == "delivery"]
    assert sorted(deliveries) == ["1", "2", "3", "4", "5"]
    first = next(r["visits"] for r in routes if {"kind": "pickup", "order": "1"} in r["visits"])
    assert first.index({"kind": "pickup", "order": "1"}) < first.index({"kind": "delivery", "order": "1"})
    return result


if __name__ == "__main__":
    print(json.dumps(preview(), indent=2))
