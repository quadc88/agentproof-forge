export type Mode = 'STRICT_AUTHENTICATED' | 'DEMO_SANDBOX'
export type Role = 'builder' | 'verifier'
export type Lifecycle =
  | 'UNINITIALIZED'
  | 'CONTRACT_LOCKED'
  | 'EVIDENCE_REJECTED_PRECHECK'
  | 'AWAITING_INDEPENDENT_VERIFICATION'
  | 'CHANGES_REQUESTED'
  | 'VERIFIED_READY_FOR_DONE'
  | 'DEMO_LOGICAL_VERIFIED'
  | 'ESCALATED'
export type Issue = {
  issueId: string
  issueKey: string
  projectId: string
  projectKey: string
}
export type Permission =
  | 'BROWSE_PROJECTS'
  | 'EDIT_ISSUES'
  | 'ADMINISTER_PROJECTS'
  | 'CREATE_ISSUES'
  | 'TRANSITION_ISSUES'
export type Config = Pick<Issue, 'projectId' | 'projectKey'> & {
  updatedAt?: number
  updatedByAccountId?: string
  builderAccountIds: string[]
  verifierAccountIds: string[]
  contractAdminAccountIds: string[]
  demoModeEnabled: boolean
  maxRemediationAttempts: number
  version: number
}
export type Actor = {
  accountId: string
  issueId: string
  projectId: string
  permissions: Partial<Record<Permission, boolean>>
}
// Construct only from trusted context, fresh Jira permissions and project configuration.
export type Access = { actor: Actor; config: Config; now: number }
export type Requirement = { reqId: string; description: string }
export type Binding = { contractVersion: number; contractHash: string }
export type Contract = {
  version: number
  contractHash: string
  sourceDescriptionHash: string
  derivedFromDescription: boolean
  requirements: Requirement[]
  lockedByAccountId: string
  lockedAt: number
}
export type Lease = {
  leaseId: string
  role: Role
  holderAccountId: string
  holderAgentLabel: string
  acquiredAt: number
  expiresAt: number
}
export type Proof = { reqId: string; note: string }
export type Delivery = Binding & {
  runId: string
  repoId: string
  gitCommitSha: string
  changedFiles: string[]
  testCommand: string
  exitCode: number
  testsPassed: number
  testsFailed: number
  testsSkipped: number
  logSha256: string
  testOutputExcerpt: string
  requirementProofs: Proof[]
}
export type Verdict = Binding & {
  runNumber: number
  runId: string
  gitCommitSha: string
  reproductionCommand: string
  reproductionExitCode: number
  reproductionSummary: string
  verdicts: (Proof & { status: 'PASS' | 'FAIL' | 'INCOMPLETE' })[]
}
export type Run = Delivery & {
  issueId: string
  projectId: string
  runNumber: number
  submitterAccountId: string
  builderAgentLabel: string
  precheckFindings: string[]
  verdict?: Verdict & {
    verifierAccountId: string
    verifierAgentLabel: string
    recordedAt: number
  }
}
export type Approval = Binding &
  Pick<Run, 'runNumber' | 'runId' | 'repoId' | 'gitCommitSha' | 'projectId'> & {
    approvalId: string
    trustLevel: 'E2'
    builderAccountId: string
    verifierAccountId: string
    approvedAt: number
  }
export type Remediation = {
  // Optional only for pre-R1 rows. Never dispatch work with unproven origin.
  projectId?: string
  contractVersion?: number
  dispatchId?: string
  dispatchedBy?: string
  remediationId: string
  reqId: string
  runNumber: number
  title: string
  failureReason: string
  passCriteria: string
  status:
    | 'PENDING'
    | 'DISPATCHING'
    | 'CREATED'
    | 'FAILED_RECOVERABLE'
    | 'UNKNOWN'
    | 'RECONCILIATION_ANOMALY'
    | 'MANUAL_RECOVERY_REQUIRED'
  subTaskKey?: string
  matchedKeys?: string[]
  dispatchedAt?: number
  dispatchTimeoutSeconds: 120
  reconcilePollCount: number
  maxReconcilePolls: 3
  lastError?: string
  updatedAt: number
}
export type State = Issue & {
  archiveHead?: string
  projectRunFloor?: number
  projectEpoch?: number
  requiresRelock?: boolean
  protectionMode: Mode
  lifecycleState: Exclude<Lifecycle, 'UNINITIALIZED'>
  contract: Contract
  version: number
  activeLease: Lease | null
  latestRunNumber: number
  remediationAttempts: number
  activeApproval: Approval | null
  demoVerification:
    | (Binding & {
        demoRecordId: string
        runNumber: number
        runId: string
        repoId: string
        gitCommitSha: string
        actorAccountId: string
        verifiedAt: number
      })
    | null
  historicalApprovals: (Approval & {
    invalidatedReason: 'NEW_EVIDENCE_RUN' | 'CONTRACT_AMENDED' | 'PROJECT_MOVED'
  })[]
  outbox: Remediation[]
  sideEffectOutbox: {
    projectId?: string
    contractVersion?: number
    reservedAt?: number
    actorAccountId?: string
    lastError?: string
    kind: 'AUDIT_COMMENT' | 'CLOSE_SUBTASK' | 'RELATES'
    runNumber: number
    status: 'PENDING' | 'DISPATCHING' | 'DONE' | 'FAILED_NONBLOCKING'
    subTaskKey?: string
  }[]
  escalationReport: {
    reason: string
    unresolvedReqs: string[]
    escalatedAt: number
  } | null
}
