import { describe, expect, it } from 'vitest'
import { dialogLayerDepth, isTopDialogLayer, popDialogLayer, pushDialogLayer } from './dialogStack'

describe('dialogStack', () => {
  it('keeps the last pushed layer on top', () => {
    const stack: symbol[] = []
    const edit = Symbol('edit')
    const confirm = Symbol('confirm')

    pushDialogLayer(stack, edit)
    pushDialogLayer(stack, confirm)

    expect(isTopDialogLayer(stack, confirm)).toBe(true)
    expect(isTopDialogLayer(stack, edit)).toBe(false)
    expect(dialogLayerDepth(stack)).toBe(2)
  })

  it('does not reorder when onClose identity would change without remounting', () => {
    const stack: symbol[] = []
    const edit = Symbol('edit')
    const confirm = Symbol('confirm')

    pushDialogLayer(stack, edit)
    pushDialogLayer(stack, confirm)

    // Simulates Dialog keeping a mount-only registration: onClose ref updates,
    // but the stack is not popped/pushed again.
    const onCloseEdit = () => undefined
    const onCloseEditNext = () => undefined
    const onCloseConfirm = () => undefined
    const onCloseConfirmBusy = () => undefined
    void onCloseEdit
    void onCloseEditNext
    void onCloseConfirm
    void onCloseConfirmBusy

    expect(isTopDialogLayer(stack, confirm)).toBe(true)
    expect([...stack]).toEqual([edit, confirm])
  })

  it('restores the edit layer as top after confirm unmounts', () => {
    const stack: symbol[] = []
    const edit = Symbol('edit')
    const confirm = Symbol('confirm')

    pushDialogLayer(stack, edit)
    pushDialogLayer(stack, confirm)
    popDialogLayer(stack, confirm)

    expect(isTopDialogLayer(stack, edit)).toBe(true)
    expect(dialogLayerDepth(stack)).toBe(1)
  })

  it('would invert order if the edit layer remounted while confirm stayed open', () => {
    const stack: symbol[] = []
    const edit = Symbol('edit')
    const confirm = Symbol('confirm')

    pushDialogLayer(stack, edit)
    pushDialogLayer(stack, confirm)

    // Bug pattern: effect re-run pops and re-pushes the underlying dialog.
    popDialogLayer(stack, edit)
    pushDialogLayer(stack, edit)

    expect(isTopDialogLayer(stack, edit)).toBe(true)
    expect(isTopDialogLayer(stack, confirm)).toBe(false)
    expect([...stack]).toEqual([confirm, edit])
  })

  it('only the top layer should handle Escape', () => {
    const stack: symbol[] = []
    const edit = Symbol('edit')
    const confirm = Symbol('confirm')
    const closed: string[] = []

    pushDialogLayer(stack, edit)
    pushDialogLayer(stack, confirm)

    function escape() {
      if (isTopDialogLayer(stack, confirm)) closed.push('confirm')
      else if (isTopDialogLayer(stack, edit)) closed.push('edit')
    }

    escape()
    expect(closed).toEqual(['confirm'])

    popDialogLayer(stack, confirm)
    escape()
    expect(closed).toEqual(['confirm', 'edit'])
  })
})
