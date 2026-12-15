import { payload, requireThat } from './guards'
type Node = { type: string; text?: string; content?: Node[] }
export function adfText(value: unknown): string {
  payload(value)
  if (typeof value === 'string') return value.replace(/\r\n?/g, '\n')
  const root = value as Node
  requireThat(root?.type === 'doc' && Array.isArray(root.content))
  function render(n: Node): string {
    requireThat(n && typeof n.type === 'string')
    if (n.type === 'text') {
      requireThat(typeof n.text === 'string')
      return n.text
    }
    if (n.type === 'hardBreak') return '\n'
    requireThat(n.content === undefined || Array.isArray(n.content))
    const text = (n.content ?? []).map(render).join('')
    return [
      'paragraph',
      'heading',
      'codeBlock',
      'listItem',
      'tableCell',
    ].includes(n.type)
      ? text + '\n'
      : text
  }
  return render(root).trimEnd()
}
