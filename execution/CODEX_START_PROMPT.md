# Codex Startup Prompt — AgentProof V1.2.1 (FROZEN)

Copy and paste the prompt below directly into Codex CLI inside the `agentproof-forge/` repository after configuring the Atlassian Forge MCP Server (`https://mcp.atlassian.com/v1/forge/mcp`):

```markdown
You are executing **AgentProof Unified Specification V1.2.1 (FROZEN)** in this repository.

1. Read `AGENTS.md`, all specification files in `specs/*.md`, and `execution/PLAN.md`, `execution/STATE.json`, and `execution/BLOCKERS.json`.
2. Execute **Stage 1 (`M1.1` and `M1.2`)** immediately:
   - Ground every Forge manifest field, Custom Entity Store attribute/conditional-transaction API, `rovo:mcp`, `app.rovo`, and function-based `jira:workflowValidator` against the connected Forge MCP Server and installed `@forge/*` `.d.ts` files. Document findings and Forge quota/cost verification in `evidence/platform-probe/sdk-notes.md`.
   - Build the minimal compilable Stage 1 probe app covering Custom Entity conditional transactions, function-based `jira:workflowValidator`, operation-level `mypermissions`, 2 `rovo:mcp` probe tools, and static manifest policy check (`T-19`).
   - Run `npm run typecheck`, `npm test`, and `forge lint` (offline only).
   - Update `execution/STATE.json` and output the exact concise runbook for **Human Gate 1** (dev site provision, non-production deploy, External MCP enable, dual-account OAuth login). Do NOT deploy to `production` in Stage 1.
3. Once Human Gate 1 is complete and Stage 1 live probe evidence (`P-01`..`P-05`, `P-06a`) is verified and saved under `evidence/platform-probe/`, proceed autonomously through **Stage 2** in strict priority order (`P0` -> `P1` -> `P1+`) without pausing between routine milestones.
4. Strictly enforce Acceptance Integrity: any unverified or failed P0 requirement must stay `BLOCKED` in `execution/STATE.json` and `execution/BLOCKERS.json`; never report documentation of a limitation as a passing test.
5. Never add `external.fetch`, `remotes`, `licensing`, or Forge LLM calls. Never incur costs, publish to Marketplace, or touch production systems without authorization.
```
