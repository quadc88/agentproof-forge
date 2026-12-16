export const words = (code: string) =>
  code
    .toLowerCase()
    .replaceAll('_', ' ')
    .replace(/^./, (c) => c.toUpperCase())
export const lifecycle = (code: string) =>
  (
    ({
      VERIFIED_READY_FOR_DONE: 'Independently verified',
      DEMO_LOGICAL_VERIFIED: 'Demo review complete',
      EVIDENCE_REJECTED_PRECHECK: 'Delivery checks failed',
      AWAITING_INDEPENDENT_VERIFICATION: 'Awaiting independent review',
      ESCALATED: 'Escalated for human review',
    }) as Record<string, string>
  )[code] ?? words(code)
