export function selectValues(node: HTMLElement) {
  function select(event: Event) {
    const field = event.target
    if (field instanceof HTMLInputElement && ['number', 'text'].includes(field.type))
      field.select()
    else if (field instanceof HTMLTextAreaElement && event.type === 'focusin')
      field.select()
  }
  node.addEventListener('focusin', select)
  node.addEventListener('click', select)
  return {
    destroy() {
      node.removeEventListener('focusin', select)
      node.removeEventListener('click', select)
    },
  }
}
