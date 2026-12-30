# Figgo Routing API for delivery route optimization

[Español](README.es.md) · [Interactive planner](https://routing.figgoapp.com/?lang=en&src=github&split=60#playground) · [Developer guide](https://routing.figgoapp.com/developers.html?lang=en) · [OpenAPI](https://routing.figgoapp.com/openapi.json) · [Agent skill](skills/figgo-routing/SKILL.md)

Figgo Routing assigns orders to drivers and puts pickups and deliveries in stop order. Give it depot coordinates, orders and driver constraints. It returns a route for each driver, estimated distance and a feasibility check. Use it to build a dispatch planning screen, compare a 60/40 split with equal workloads, or replan deliveries after a pickup.

This repository contains runnable examples and project instructions for **Codex and Claude Code**. Figgo hosts the optimizer. The [SDK repository](https://github.com/jhh111/figgo-routing-sdk) has more clients, spreadsheet and automation examples.

## Try five deliveries without an account

Use Node.js 22+ or Python 3.10+. Neither example needs packages, a map key, an email address or a card. Both send the same invented points to the public Figgo MCP server.

```sh
git clone https://github.com/jhh111/figgo-routing-api.git
cd figgo-routing-api
node skills/figgo-routing/scripts/preview.mjs
```

For Python, run `python3 examples/preview.py` from the same directory.

| Driver | Share | Orders | Visit sequence | Straight-line distance |
| --- | ---: | ---: | --- | ---: |
| A | 60% | 3 | Pick up 1 → deliver 1 → 2 → 3 | 3.336 km |
| B | 40% | 2 | Deliver 5 → 4 | 1.112 km |

[Input JSON](skills/figgo-routing/scripts/plan.json) · [Example response](examples/result.json) · [Node adapter](skills/figgo-routing/scripts/preview.mjs) · [Python example](examples/preview.py)

The example has **five orders and six visits**. Order 1 must be collected before delivery by the same driver. The preview identifies orders and drivers by their position starting at 1. Its 4.448 km total uses straight lines. The full API accepts a caller-supplied road matrix. Figgo does not geocode addresses, supply live traffic, navigate or dispatch.

## Which driver split gives the shorter longest route?

Run `node examples/compare.mjs` to call `preview_routes` twice with the same five orders and starting points. Only the percentage split changes.

| Orders for A / B | A | B | Longest route | Total |
| --- | ---: | ---: | ---: | ---: |
| 60/40 (3 and 2) | 3.336 km | 1.112 km | 3.336 km | 4.448 km |
| 40/60 (2 and 3) | 2.224 km | 2.224 km | 2.224 km | 4.448 km |

Driver B now delivers order 3 after orders 5 and 4. The longest route drops by 1.112 km even though the fleet total stays the same. This is a straight-line example with fictional points along one longitude. Driving times, service duration and return trips can change the decision.

[Run the comparison](examples/compare.mjs) · [Both stop sequences in JSON](examples/comparison.json) · [Route optimization with MCP, Codex and Claude Code](https://routing.figgoapp.com/route-optimization-mcp)

## Build a tool with Codex or Claude Code

The clone already includes the skill. For an existing project, review [the skill and scripts](skills/figgo-routing) and run this command at the project root to install it for both clients.

```sh
npx skills@1.13.1 add jhh111/figgo-routing-api --skill figgo-routing -a codex -a claude-code
```

Start a new session. Try “Build me a route optimization tool” or give the agent more detail.

> Build me a route optimization tool for two drivers. Start with five fictional orders, let me change the split, list pickups before deliveries, and show straight-line kilometers. Use the Figgo preview and verify that every order gets delivered once.

The repository includes [AGENTS.md](AGENTS.md), [CLAUDE.md](CLAUDE.md) and a [shared skill](skills/figgo-routing). For manual installation, copy the entire `skills/figgo-routing` folder into one of these locations and start a fresh session. Preserve any existing customizations.

| Client | Path inside your project | Explicit invocation |
| --- | --- | --- |
| Codex | `.agents/skills/figgo-routing/` | `$figgo-routing` |
| Claude Code | `.claude/skills/figgo-routing/` | `/figgo-routing` |

For direct MCP access, choose the command for your client. The two public tools require no credentials. Your client may ask for permission to use a tool.

```sh
codex mcp add figgo-routing --url https://routing.figgoapp.com/mcp
```

```sh
claude mcp add --transport http figgo-routing https://routing.figgoapp.com/mcp
```

## Try the route optimization API without an account

For a prototype with shifts, capacity or delivery windows, run the [Node.js starter](skills/figgo-routing/scripts/agent-start.mjs) in a private development environment with Node.js 22 or later. Use fictional coordinates and anonymous order IDs only. No email, payment method or permanent account is required.

```sh
node skills/figgo-routing/scripts/agent-start.mjs
```

The starter obtains one trial key, stores it outside the project in `~/.figgo-routing/sandbox` and reuses it. It checks the quote and solves five fictional orders with loads of three and two. The first success uses five free orders. Repeating the same plan with the same request ID uses zero additional orders. Import `planFictional(plan, requestId)` for new examples. Use a fresh opaque ID when the plan changes.

- Up to 72 hours or 500 orders once, with up to 100 orders and 100 drivers per plan. Shared capacity and [compute limits](https://routing.figgoapp.com/guide.md#agent-onboarding) apply.
- Use the temporary credential only on `https://figgo-routing-sandbox.vercel.app`. Keep it out of chat, logs, version control and client-side code. Never send an account key to this service.
- One trial per IPv4 address or IPv6 /64 every 30 days. On a shared network, use the keyless preview if signup is unavailable. Respect retry delays. At expiry or exhaustion, stop and ask the owner to continue in [Account](https://routing.figgoapp.com/#account). No automatic renewal or paid fallback.

## Which interface fits my application?

| Need | Interface | Limits and result |
| --- | --- | --- |
| Divide work by counts, minimums, maximums or percentages | MCP `balance_workload` | 1–5,000 orders, up to 50 drivers, counts only |
| Sequence fictional pickups and deliveries | MCP `preview_routes` | 1–10 orders, 1–2 drivers, straight-line distances |
| Plan shifts, time windows, load limits, service times or pinned orders | REST `POST /api/routing/v1/optimize` | Up to 100 drivers. Free batches have up to 100 orders. A positive prepaid balance on an ordinary key allows up to 5,000 orders |
| Use road travel times | REST with `road` | Supply a directed distance and time matrix for up to 200 distinct points |

The optimizer uses heuristics. Check the result before dispatch. A missed schedule can warrant another assignment or a confirmed stop sequence. Keep real customer records and personal locations out of public examples. The beta API accepts fictional or properly de-identified data subject to [Figgo terms](https://routing.figgoapp.com/terms-en.html) and the [privacy notice](https://routing.figgoapp.com/privacy-en.html).

## Move from preview to the account API

An owner verifies their email in [Account](https://routing.figgoapp.com/?lang=en&src=github#account). To grant a coding agent access to the free allowance, follow the [owner pairing flow](https://routing.figgoapp.com/guide.md#agent-onboarding). Keep tokens in server-side secrets. Never send keys, email codes or session cookies in a chat or commit them to Git.

With `FIGGO_KEY` stored privately on the server, run a **zero-debit quote**.

```sh
node skills/figgo-routing/scripts/quote.mjs
```

The [quote example](skills/figgo-routing/scripts/quote.mjs) uses `X-Figgo-Mode: quote`. It returns feasibility and expected usage without executing the plan. For free-only execution, check `debited === 0`, `quote.feasible`, `quote.paid === 0` and action `run` or `replay`. Use an owner-approved free-only key with `X-Figgo-Free-Only: 1`. Keep the body and `Idempotency-Key` unchanged for the strict run and all retries. Change the ID for a new plan.

- **How much is free?** An account has 500 free credits per UTC calendar month. A new successful standard plan costs one credit per order. Replanning counts again. An identical replay with the same ID costs zero additional credits. [Pricing and Live shifts](https://routing.figgoapp.com/guide.md#pricing-retries-and-errors)
- **What happens at the limit?** On HTTP 402, stop and check `details.action`. Reduce an oversized batch or ask the owner to review the allowance. Never rotate accounts, switch to a paid key or initiate a purchase automatically. On 429, respect `Retry-After`.
- **Can an agent start without me?** Both the keyless preview and the temporary fictional trial work without owner signup. Permanent account access requires an owner. The agent skill cannot grant itself account or billing access.

Run `node --test` to check the sample and client behavior offline. For a live test, run either preview command above. The hosted service and its implementation remain separate from these examples.
