import { describe, expect, it } from 'vitest'
import { PICKER_ID, pickerStart } from '../../../../src/platform/web/picker-start'

describe('pickerStart', () => {
  it('starts in the open document folder when its handle is known', () => {
    const handle = { kind: 'file', name: 'plan.md' } as unknown as FileSystemHandle
    expect(pickerStart(handle)).toEqual({ id: PICKER_ID, startIn: handle })
  })

  it('falls back to the folder the browser remembers for mditor', () => {
    expect(pickerStart(null)).toEqual({ id: PICKER_ID })
    expect(pickerStart(undefined)).toEqual({ id: PICKER_ID })
  })
})
