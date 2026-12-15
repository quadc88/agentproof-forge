import api, { getAppContext, route, type Response } from '@forge/api'
import { kvs, Filter, FilterConditions, ForgeKvsAPIError } from '@forge/kvs'
import { bounded, digest, matches, type Fixture } from './checks'
import { principal, type Caller } from './principal'

const entityName = 'ap-issue-state'
const read = (id: string) => kvs.entity<Fixture>(entityName).get(id)
type Input = { issueKeyOrId: string; mode?: string }
const numeric = (id: unknown): id is string =>
  typeof id === 'string' && /^\d{1,30}$/.test(id)

async function json(response: Response) {
  if ([401, 403].includes(response.status))
    throw Error(
      '403 FORGE_USER_CONSENT_REQUIRED: check Jira access and app consent',
    )
  if (!response.ok) throw Error('JIRA_REQUEST_FAILED')
  return response.json()
}

async function resolveIssue(key: string, validator = false) {
  const client = validator ? api.asApp() : api.asUser()
  const issue = await json(
    await client.requestJira(
      route`/rest/api/3/issue/${key}?fields=project,summary,description,status,issuetype`,
    ),
  )
  const projectId = issue.fields?.project?.id
  if (!numeric(issue.id) || !numeric(projectId)) throw Error('INVALID_ISSUE')
  return {
    issueId: issue.id,
    projectId,
    description: issue.fields.description as unknown,
  }
}

async function inspect(input: Input, context: Caller) {
  const accountId = principal(context)
  if (getAppContext().environmentType !== 'DEVELOPMENT' || !accountId)
    throw Error('FORBIDDEN')
  const key = input?.issueKeyOrId
  if (
    typeof key !== 'string' ||
    !/^(?:[A-Z][A-Z0-9_]{0,29}-)?[1-9]\d{0,29}$/.test(key)
  )
    throw Error('400 INVALID_INPUT')
  const { issueId, projectId, description } = await resolveIssue(key)
  const user = api.asUser()
  const issue = await json(
    await user.requestJira(
      route`/rest/api/3/mypermissions?issueId=${issueId}&permissions=BROWSE_PROJECTS,EDIT_ISSUES,TRANSITION_ISSUES`,
    ),
  )
  const project = await json(
    await user.requestJira(
      route`/rest/api/3/mypermissions?projectId=${projectId}&permissions=CREATE_ISSUES,ADMINISTER_PROJECTS`,
    ),
  )
  function flag(data: typeof issue, permission: string): boolean {
    const value = data?.permissions?.[permission]?.havePermission
    if (typeof value !== 'boolean') throw Error('MISSING_PERMISSION_FLAG')
    return value
  }
  const flags = {
    BROWSE_PROJECTS: flag(issue, 'BROWSE_PROJECTS'),
    EDIT_ISSUES: flag(issue, 'EDIT_ISSUES'),
    TRANSITION_ISSUES: flag(issue, 'TRANSITION_ISSUES'),
    CREATE_ISSUES: flag(project, 'CREATE_ISSUES'),
    ADMINISTER_PROJECTS: flag(project, 'ADMINISTER_PROJECTS'),
  }
  if (!flags.BROWSE_PROJECTS)
    throw Error('403 UNAUTHORIZED_JIRA_PERMISSION BROWSE_PROJECTS')
  return {
    report: { accountId, issueId, projectId, flags },
    description,
  }
}

export async function permissions(input: Input, context: Caller) {
  return (await inspect(input, context)).report
}

function write(id: string, value: Fixture, expected?: number) {
  const clause =
    expected === undefined
      ? FilterConditions.notExists()
      : FilterConditions.equalTo(expected)
  return kvs
    .transact()
    .set(id, bounded(value), {
      entityName,
      conditions: new Filter<Fixture>().and('version', clause),
    })
    .execute()
}

export async function race(input: Input, context: Caller) {
  const { report, description } = await inspect(input, context)
  const { issueId, projectId, flags } = report
  for (const key of ['ADMINISTER_PROJECTS', 'EDIT_ISSUES'] as const)
    if (!flags[key]) throw Error('403 UNAUTHORIZED_JIRA_PERMISSION ' + key)
  if (input.mode !== 'BLOCK' && input.mode !== 'BASELINE')
    throw Error('400 INVALID_INPUT')
  const prior = await read(issueId)
  if (prior && prior.projectId !== projectId) throw Error('PROJECT_MOVED')
  const seed: Fixture = {
    projectId,
    version: (prior?.version ?? 0) + 1,
    winner: 'seed',
    allowFixture: false,
    descriptionHash: digest(description),
    samples: ['one', 'two'],
    details: { nested: { enabled: true } },
  }
  await write(issueId, seed, prior?.version)
  const outcomes = await Promise.all(
    ['left', 'right'].map(async (winner) => {
      try {
        await write(
          issueId,
          {
            ...seed,
            version: seed.version + 1,
            winner,
            allowFixture: input.mode === 'BASELINE',
          },
          seed.version,
        )
        return { winner, committed: true }
      } catch (err) {
        if (!(err instanceof ForgeKvsAPIError)) throw err
        return {
          winner,
          committed: false,
          code: err.code,
          status: err.responseDetails.status,
        }
      }
    }),
  )
  const stored = await read(issueId)
  return {
    ...report,
    expectedVersion: seed.version,
    outcomes,
    stored,
    omitted: stored !== undefined && !Object.hasOwn(stored, 'optional'),
  }
}

type Event = { issue: { id: string | number }; modifiedFields?: Record<string, unknown> }
export async function gate(event: Event) {
  const start = Date.now()
  let reason = 'environment'
  try {
    if (getAppContext().environmentType !== 'DEVELOPMENT') throw Error()
    reason = 'issue-id'
    const raw = event.issue.id
    const id = typeof raw === 'number' && Number.isSafeInteger(raw) && raw > 0
      ? String(raw) : raw
    if (!numeric(id)) throw Error()
    reason = 'entity-read'
    const state = await read(id)
    if (state === undefined) {
      reason = 'untracked'
      return { result: true }
    }
    reason = 'transition-fields'
    const edits = event.modifiedFields
    if (!edits || typeof edits !== 'object' || Array.isArray(edits))
      throw Error()
    reason = 'jira-read'
    const live = await resolveIssue(id, true)
    if (id !== live.issueId) throw Error()
    if (!matches(state, live.projectId, live.description, edits)) {
      reason = 'blocked'
      return {
        result: false,
        errorMessage:
          'Probe blocked by stored state, project or description drift.',
      }
    }
    reason = 'baseline'
    return { result: true }
  } catch {
    return {
      result: false,
      errorMessage:
        'AgentProof could not verify authoritative acceptance state (fail-closed).',
    }
  } finally {
    console.info({
      reason,
      issueIdType: typeof event?.issue?.id,
      elapsedMs: Date.now() - start,
      hasFields: !!event?.modifiedFields,
      descriptionEdited: Object.hasOwn(
        event?.modifiedFields ?? {},
        'description',
      ),
    })
  }
}
