import {
  kvs,
  Filter,
  FilterConditions as F,
  ForgeKvsAPIError,
} from '@forge/kvs'
import type { Config, Run, State } from '../types/protocol'
import { entity, ProtocolError, requireThat } from '../core/guards'
import { digest } from '../checks'
import type { Entry } from './idempotencyService'

export type Reply = Record<string, unknown>
export type Commit = {
  before?: State
  state?: State
  configVersion?: number
  config?: Config
  run?: Run
  cache?: { key: string; value: Entry<Reply> }
}
export interface Repository {
  state(id: string): Promise<State | undefined>
  config(id: string): Promise<Config | undefined>
  run(id: string, n: number): Promise<Run | undefined>
  cache(key: string): Promise<Entry<Reply> | undefined>
  page(
    projectId: string,
    cursor?: string,
  ): Promise<{ ids: string[]; next?: string }>
  commit(change: Commit): Promise<void>
}
const names = {
  state: 'ap-issue-state',
  config: 'ap-project-config',
  run: 'ap-evidence-run',
  cache: 'ap-idempotency',
}
type Row = {
  version: number
  projectId: string
  issueId: string
  lifecycleState: string
  data: string
}
const runKey = (id: string, n: number) => id + '#run#' + n
// Encode nested values as JSON inside a declared string attribute. Measure the
// actual (escaped) stored entity too. The indexed and CAS attributes stay typed.
function encode(value: unknown) {
  return JSON.stringify(entity(value))
}
function decode<T>(row: { data: string } | undefined): T | undefined {
  if (row === undefined) return undefined
  requireThat(row && typeof row.data === 'string', 'CORRUPT_STATE', 503)
  return JSON.parse(row.data) as T
}
export async function commit(change: Commit) {
  const { before, state, run, config, cache, configVersion } = change
  requireThat(Boolean(state) !== Boolean(config))
  const tx = kvs.transact()
  if (state) {
    requireThat(
      state.version === (before?.version ?? 0) + 1 &&
        (!before || before.issueId === state.issueId),
    )
    const { issueId, projectId, version, lifecycleState } = state
    const cond = new Filter<Row>().and(
      'version',
      before ? F.equalTo(before.version) : F.notExists(),
    )
    if (run?.verdict)
      cond.and('lifecycleState', F.equalTo('AWAITING_INDEPENDENT_VERIFICATION'))
    tx.set(
      issueId,
      entity({
        issueId,
        projectId,
        version,
        lifecycleState,
        data: encode(state),
      }),
      { entityName: names.state, conditions: cond },
    )
    if (before) {
      const retired =
        before.projectId !== projectId ||
        before.contract.version !== state.contract.version
      requireThat(retired === (state.archiveHead !== before.archiveHead))
    }
    if (before && state.archiveHead !== before.archiveHead) {
      const key = state.archiveHead
      requireThat(key && key.length <= 500)
      const [operation, scopeId, accountId, id, ...extra] = key.split('#')
      requireThat(
        operation === 'retire-cycle' &&
          scopeId === issueId &&
          accountId &&
          id === String(before.version) &&
          !extra.length,
      )
      const moved = before.projectId !== projectId
      requireThat(
        (moved || state.contract.version === before.contract.version + 1) &&
          !state.outbox.length &&
          !state.sideEffectOutbox.length,
      )
      const responseJson = {
        reason: moved ? 'PROJECT_MOVED' : 'CONTRACT_AMENDED',
        projectId: before.projectId,
        contractVersion: before.contract.version,
        contractHash: before.contract.contractHash,
        throughRun: before.latestRunNumber,
        previous: before.archiveHead,
        outbox: before.outbox,
        sideEffectOutbox: before.sideEffectOutbox,
        escalationReport: before.escalationReport,
      }
      const requestHash = digest(responseJson)
      const receipt: Entry<Reply> = {
        operation,
        scopeId,
        accountId,
        requestHash,
        statusCode: 200,
        responseJson,
        createdAt: Date.now(),
      }
      tx.set(key, entity({ requestHash, data: encode(receipt) }), {
        entityName: names.cache,
        conditions: new Filter<{ requestHash: string; data: string }>().and(
          'requestHash',
          F.notExists(),
        ),
      })
    }
    if (configVersion !== undefined) {
      tx.check<{ version: number }>(projectId, {
        entityName: names.config,
        conditions: new Filter<{ version: number }>().and(
          'version',
          configVersion ? F.equalTo(configVersion) : F.notExists(),
        ),
      })
    }
    if (run) {
      requireThat(
        run.issueId === issueId &&
          run.projectId === projectId &&
          run.runNumber === state.latestRunNumber,
      )
      const condition = new Filter<{
        runId: string
        finalized: boolean
        data: string
      }>().and('runId', run.verdict ? F.equalTo(run.runId) : F.notExists())
      if (run.verdict) condition.and('finalized', F.equalTo(false))
      tx.set(
        runKey(issueId, run.runNumber),
        entity({
          runId: run.runId,
          finalized: !!run.verdict,
          data: encode(run),
        }),
        { entityName: names.run, conditions: condition },
      )
    }
  }
  if (config) {
    requireThat(config.version === (configVersion ?? 0) + 1 && !run)
    tx.set(
      config.projectId,
      entity({ version: config.version, data: encode(config) }),
      {
        entityName: names.config,
        conditions: new Filter<{ version: number; data: string }>().and(
          'version',
          configVersion ? F.equalTo(configVersion) : F.notExists(),
        ),
      },
    )
  }
  if (cache) {
    tx.set(
      cache.key,
      entity({
        requestHash: cache.value.requestHash,
        data: encode(cache.value),
      }),
      {
        entityName: names.cache,
        conditions: new Filter<{ requestHash: string; data: string }>().and(
          'requestHash',
          F.notExists(),
        ),
      },
    )
  }
  try {
    await tx.execute()
  } catch (e) {
    if (
      e instanceof ForgeKvsAPIError &&
      (e.responseDetails.status === 409 ||
        e.code === 'CONDITIONAL_CHECK_FAILED' ||
        e.code === 'TRANSACTION_CONFLICT')
    )
      throw new ProtocolError(409, 'CONCURRENT_STATE_CONFLICT')
    throw e
  }
}
export const store: Repository = {
  async state(id) {
    const row = await kvs.entity<Row>(names.state).get(id)
    const state = decode<State>(row)
    if (row)
      requireThat(
        state &&
          state.issueId === id &&
          state.projectId === row.projectId &&
          state.version === row.version &&
          state.lifecycleState === row.lifecycleState,
        'CORRUPT_STATE',
        503,
      )
    return state
  },
  async config(id) {
    const row = await kvs
      .entity<{ version: number; data: string }>(names.config)
      .get(id)
    if (row === undefined) return undefined
    const config = decode<Config>(row)
    requireThat(
      config &&
        config.projectId === id &&
        config.version === row.version &&
        Array.isArray(config.builderAccountIds) &&
        Array.isArray(config.verifierAccountIds) &&
        Array.isArray(config.contractAdminAccountIds),
      'CORRUPT_CONFIG',
      503,
    )
    return config
  },
  async run(id, n) {
    const row = await kvs
      .entity<{ runId: string; finalized: boolean; data: string }>(names.run)
      .get(runKey(id, n))
    if (row === undefined) return undefined
    const run = decode<Run>(row)
    requireThat(
      run &&
        run.issueId === id &&
        run.runNumber === n &&
        run.runId === row.runId &&
        !!run.verdict === row.finalized,
      'CORRUPT_RUN',
      503,
    )
    return run
  },
  async cache(key) {
    return decode<Entry<Reply>>(
      await kvs.entity<{ data: string }>(names.cache).get(key),
    )
  },
  async page(projectId, cursor) {
    const query = kvs
      .entity<Row>(names.state)
      .query()
      .index('by-project', { partition: [projectId] })
      .limit(25)
    const result = await (cursor ? query.cursor(cursor) : query).getMany()
    return { ids: result.results.map((r) => r.key), next: result.nextCursor }
  },
  commit,
}
