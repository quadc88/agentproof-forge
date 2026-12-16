import { invoke } from './bridge'
const button = document.querySelector('button')!,
  output = document.querySelector('output')!,
  area = document.querySelector('textarea')!
button.onclick = async () => {
  button.disabled = true
  area.hidden = true
  area.value = ''
  output.value = 'Checking…'
  try {
    const record = await invoke<{ markdown?: string }>('record')
    if (!record.markdown) throw Error()
    area.value = record.markdown
    try {
      await navigator.clipboard.writeText(record.markdown)
    } catch {
      area.hidden = false
      area.select()
      let copied = false
      try {
        copied = !!document.execCommand?.('copy')
      } catch {
        /* Keep the selection for manual copy. */
      }
      if (!copied) {
        output.value = 'Press Ctrl+C or ⌘C to copy.'
        return
      }
      area.hidden = true
    }
    output.value = 'Copied'
  } catch {
    output.value = 'Record unavailable. Refresh the issue.'
  } finally {
    button.disabled = false
  }
}
