type Input = {
  source: string
  requirements: { reqId: string; description: string }[]
}
type Client = {
  call(name: string, params: Record<string, unknown>): Promise<unknown>
}
export function controller(options: {
  dir: string
  target: {
    id: string
    key: string
    projectId: string
    policyVersion: number
    maxAttempts: number
  }
  clients: Client[]
  verify: (identities: unknown[]) => void
  limits?: Partial<
    Record<
      'rounds' | 'calls' | 'agent' | 'test' | 'wall' | 'invocations',
      number
    >
  >
  rolesApi: {
    builder(
      data: Input & {
        failedTests: string
        findings: string[]
        review: unknown[]
      },
      ms: number,
    ): { source: string; rationale: string }
    verifier(
      data: Input & {
        gitCommitSha: string
        reproduction: Record<string, unknown>
      },
      ms: number,
    ): { reqId: string; status: 'PASS' | 'FAIL' | 'INCOMPLETE'; note: string }[]
  }
}): Promise<{ outcome: string; rounds?: number; digest?: string }>
