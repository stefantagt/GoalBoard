/** Pure helpers for modal layer order. Used by Dialog so Escape/backdrop hit only the top layer. */

export function pushDialogLayer(stack: symbol[], id: symbol): void {
  stack.push(id)
}

export function popDialogLayer(stack: symbol[], id: symbol): void {
  const index = stack.indexOf(id)
  if (index >= 0) stack.splice(index, 1)
}

export function isTopDialogLayer(stack: symbol[], id: symbol): boolean {
  return stack.length > 0 && stack[stack.length - 1] === id
}

export function dialogLayerDepth(stack: symbol[]): number {
  return stack.length
}
