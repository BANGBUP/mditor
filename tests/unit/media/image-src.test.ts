import { describe, expect, it } from 'vitest'
import {
  basename,
  dirname,
  extensionForMime,
  isPathInside,
  joinPath,
  resolveImageSrc,
  stamp,
  uncRoot,
} from '../../../src/media/image-src'

const DOC = 'D:\\notes\\daily\\오늘.md'

describe('isPathInside', () => {
  const dir = 'D:\\notes\\daily'
  it('accepts the folder and its children (any case/separator)', () => {
    expect(isPathInside(dir, 'D:\\notes\\daily\\assets\\p.png')).toBe(true)
    expect(isPathInside(dir, 'd:/notes/daily/p.png')).toBe(true)
    expect(isPathInside(dir, dir)).toBe(true)
  })
  it('rejects siblings, parents and empty dir', () => {
    expect(isPathInside(dir, 'D:\\notes\\other\\p.png')).toBe(false)
    expect(isPathInside(dir, 'D:\\notes\\dailyX\\p.png')).toBe(false)
    expect(isPathInside(dir, 'D:\\secret.png')).toBe(false)
    expect(isPathInside('', 'D:\\notes\\daily\\p.png')).toBe(false)
  })
})

describe('resolveImageSrc', () => {
  it('resolves relative paths against the document folder', () => {
    expect(resolveImageSrc(DOC, 'assets/그림%201.png', true)).toEqual({ kind: 'local', path: 'D:\\notes\\daily\\assets\\그림 1.png' })
    expect(resolveImageSrc(DOC, './a.png?x=1#y', true)).toEqual({ kind: 'local', path: 'D:\\notes\\daily\\a.png' })
    expect(resolveImageSrc(DOC, '../../../../up.png', true)).toEqual({ kind: 'local', path: 'D:\\up.png' })
  })

  it('accepts absolute and file:// paths', () => {
    expect(resolveImageSrc(null, 'C:/img/a.png', true)).toEqual({ kind: 'local', path: 'C:\\img\\a.png' })
    expect(resolveImageSrc(null, 'file:///C:/img/%ED%95%9C.png', true)).toEqual({ kind: 'local', path: 'C:\\img\\한.png' })
  })

  it('blocks network paths outside the document share (credential leak)', () => {
    for (const src of ['\\\\attacker\\s\\a.png', '//attacker/s/a.png', '%5C%5Cattacker%5Cs%5Ca.png', '\\\\attacker@SSL\\s\\a.png', '\\\\?\\C:\\a.png']) {
      expect(resolveImageSrc(DOC, src, true)).toEqual({ kind: 'blocked' })
    }
  })

  it('allows images on the same share as a network document', () => {
    const doc = '\\\\nas\\docs\\notes\\a.md'
    expect(resolveImageSrc(doc, 'img/b.png', true)).toEqual({ kind: 'local', path: '\\\\nas\\docs\\notes\\img\\b.png' })
    expect(resolveImageSrc(doc, '\\\\NAS\\docs\\x.png', true)).toEqual({ kind: 'local', path: '\\\\NAS\\docs\\x.png' })
    expect(resolveImageSrc(doc, '\\\\other\\docs\\x.png', true)).toEqual({ kind: 'blocked' })
    expect(uncRoot('C:\\x')).toBeNull()
  })

  it('applies the remote image setting and refuses plain http', () => {
    expect(resolveImageSrc(DOC, 'https://x.com/a.png', true)).toEqual({ kind: 'remote', url: 'https://x.com/a.png' })
    expect(resolveImageSrc(DOC, 'https://x.com/a.png', false)).toEqual({ kind: 'blocked' })
    expect(resolveImageSrc(DOC, 'http://intranet/a.png', true)).toEqual({ kind: 'blocked' })
  })

  it('passes inline images through and blocks other schemes', () => {
    expect(resolveImageSrc(DOC, 'data:image/png;base64,AA', false).kind).toBe('inline')
    expect(resolveImageSrc(DOC, 'blob:http://x/1', false).kind).toBe('inline')
    for (const src of ['javascript:alert(1)', 'file://server/x.png', '', 'relative.png']) {
      expect(resolveImageSrc(src === 'relative.png' ? null : DOC, src, true)).toEqual({ kind: 'blocked' })
    }
  })

  it('keeps malformed escapes as text', () => {
    expect(resolveImageSrc(DOC, 'a%zz.png', true)).toEqual({ kind: 'local', path: 'D:\\notes\\daily\\a%zz.png' })
  })
})

describe('path helpers', () => {
  it('splits paths', () => {
    expect(dirname(DOC)).toBe('D:\\notes\\daily')
    expect(basename(DOC)).toBe('오늘.md')
    expect(dirname('plain')).toBe('')
    expect(joinPath('C:', 'a/./b/../c')).toBe('C:\\a\\c')
  })
})

describe('extensionForMime / stamp', () => {
  it('maps image types', () => {
    expect(extensionForMime('image/JPEG')).toBe('jpg')
    expect(extensionForMime('image/svg+xml')).toBeNull()
  })

  it('formats local time', () => {
    expect(stamp(new Date(2026, 11, 2, 9, 5, 7))).toBe('20261202-090507')
  })
})
