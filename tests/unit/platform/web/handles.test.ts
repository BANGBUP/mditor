import { describe, expect, it } from 'vitest'
import { createRegistry, type StoredFile } from '../../../../src/platform/web/handles'

const entry = (name: string): StoredFile => ({ name, handle: null, file: null })

describe('createRegistry', () => {
  it('uses the file name as the path when it is free', () => {
    const reg = createRegistry()
    expect(reg.put(entry('notes.md'))).toBe('notes.md')
    expect(reg.get('notes.md')?.name).toBe('notes.md')
  })

  it('dedupes a second file that shares a name', () => {
    const reg = createRegistry()
    const first = reg.put(entry('notes.md'))
    const second = reg.put(entry('notes.md'))
    expect(second).not.toBe(first)
    expect(reg.get(first)).not.toBe(reg.get(second))
  })

  it('reserves a path for a save target before any entry exists', () => {
    const reg = createRegistry()
    const path = reg.reserve('untitled.md')
    expect(reg.has(path)).toBe(true)
    expect(reg.get(path)?.handle).toBeNull()
  })

  it('reports unknown paths as absent', () => {
    const reg = createRegistry()
    expect(reg.has('missing.md')).toBe(false)
    expect(reg.get('missing.md')).toBeUndefined()
  })
})
