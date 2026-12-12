# AGENTS.md — AgentProof Autonomous Execution Charter (V1.2.1 — FROZEN)

## 1. Authority & Single Source of Truth
- All authoritative requirements live exclusively in `specs/*.md` (**Version 1.2.1 — FROZEN**). No prior drafts or competing amendment documents apply.
- Persistent execution tracking lives in `execution/PLAN.md`, `execution/STATE.json`, `execution/BLOCKERS.json`, and `execution/HANDOFF.md`. Update `execution/STATE.json` after every milestone.
- Product scope is **frozen**. Do NOT restart market research, redesign the product, add unapproved features, or expand contest scope beyond `specs/PRODUCT.md`.

## 2. Mandatory Grounding Against Live Platform Docs & SDK Types
Before writing or editing `manifest.yml`, Custom Entity definitions, `rovo:mcp` modules, `jira:workflowValidator`, or `@forge/react` components:
1. Query the connected Atlassian Forge MCP Server (`https://mcp.atlassian.com/v1/forge/mcp`) AND inspect installed `node_modules/@forge/*/*.d.ts` type definitions.
2. Verify exact Custom Entity supported attribute types, array/object/null mapping, transaction condition syntax, 240 KiB object size constraints, `jira:workflowValidator` return/timeout semantics, and `app.rovo` manifest fields.
3. Record verified SDK versions, exact schemas, and platform quota/cost checks in `evidence/platform-probe/sdk-notes.md`.

## 3. Non-Negotiable Safety, Cost & Distribution Guardrails
- **Zero External Network Egress:** `manifest.yml` MUST NOT declare `permissions.external.fetch`, `remotes`, or `providers`. The Forge app must remain eligible for `Runs on Atlassian`.
- **Zero Paid APIs / Zero Forge LLM Calls:** Do NOT call Forge LLM modules, OpenAI/Gemini APIs, or any paid external service from inside Forge.
- **Contest Installation Link Safety:** Do NOT add `licensing` to `manifest.yml` and do NOT submit to Atlassian Marketplace. Keep Forge compatibility Jira-only for Contest MVP.
- **No Unauthorized Production / Financial Actions:** Never deploy to `production`, enable Sharing, publish to Marketplace, incur costs, or touch production repositories without explicit operator authorization.
- **Acceptance Integrity (No Papered-Over Failures):** Never pass a platform atomicity, permission, or workflow-gate test solely with an in-memory mock that fabricates unverified Forge behavior. An unverified or failed P0 limitation MUST remain explicitly `BLOCKED` in `execution/STATE.json` and `execution/BLOCKERS.json` unless an authorized human scope exception is recorded. Documenting a limitation alone NEVER counts as passing a mandatory acceptance test.

## 4. Three-Stage Authorization Model
1. **Stage 1 — Live Platform Probe:** Build minimal probe app -> pause ONLY for **Human Gate 1** (one-time dev site provisioning, non-production deploy, External MCP Admin toggle, dual-account OAuth) -> execute live probes `P-01` through `P-06a` (distribution prerequisites only; NO `production` deploy in Stage 1) -> persist raw evidence under `evidence/platform-probe/`.
2. **Stage 2 — Autonomous Development:** Once Stage 1 passes (or an authorized human scope exception is explicitly logged), execute `M2.1` through `M2.8` continuously in strict priority order (`P0` -> `P1` -> `P1+`) without pausing between sub-steps for routine approvals.
3. **Stage 3 — Independent Acceptance & Release:** Package code, raw test/live/security evidence, and `execution/HANDOFF.md` for independent GPT review -> fix all review findings -> pause for **Human Gate 2** (authorized `production` deployment, Sharing link activation, clean-site install test `P-06b`, demo video, Devpost submission).

## 5. Stop Conditions (Anti-Premature-Stop Policy)
Do **NOT** stop after a single error or an arbitrary small retry count. Pause and log a structured entry in `execution/BLOCKERS.json` ONLY when one of the following occurs:
1. **Unavoidable Human Gate:** Human Gate 1 (dev sandbox + OAuth), Human Gate 2 (production deploy + Sharing + submission), or an explicit scope exception decision.
2. **Hard Platform Blocker:** A verified Atlassian platform limitation or outage blocks a mandatory P0 acceptance gate after consulting Forge MCP docs and testing concrete workarounds. Keep status explicitly `BLOCKED`.
3. **No-Progress Loop:** 5 consecutive fix attempts on the exact same root cause produce identical failure output with zero measurable diagnostic delta.
4. **Execution Budget Exhausted:** Session context/time budget reached — flush a clean checkpoint to `execution/STATE.json` and `execution/HANDOFF.md` so the next session resumes cleanly.
