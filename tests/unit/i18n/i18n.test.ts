import { afterEach, describe, expect, it } from 'vitest'
import { detectLocale, locale, localeFromQuery, MESSAGES, setLocale, t } from '../../../src/i18n'
import { planBelow, summaryUpdate, trailingOwnCount, type KindValues } from '../../../src/table/compute'
import { DEFAULT_EFFORT } from '../../../src/table/effort'
import { applyTooltips } from '../../../src/editor/tooltips'
import { installTableMenu } from '../../../src/ui/table-menu'
import { suggestedFileName, emptyDoc } from '../../../src/state/document'

afterEach(() => setLocale('ko'))

/** Every key path of a message tree; functions and arrays count as leaves. */
function keyPaths(value: unknown, prefix = ''): string[] {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return [prefix]
  return Object.entries(value).flatMap(([key, child]) => keyPaths(child, prefix ? `${prefix}.${key}` : key))
}

/** Leaves of a message tree with their kind (string, function arity, array length). */
function leafShapes(value: unknown, prefix = ''): string[] {
  if (typeof value === 'function') return [`${prefix}:fn${value.length}`]
  if (Array.isArray(value)) return [`${prefix}:array${value.length}`]
  if (value === null || typeof value !== 'object') return [`${prefix}:${typeof value}`]
  return Object.entries(value).flatMap(([key, child]) => leafShapes(child, prefix ? `${prefix}.${key}` : key))
}

describe('detectLocale', () => {
  it('picks Korean for ko language tags', () => {
    expect(detectLocale('ko-KR')).toBe('ko')
    expect(detectLocale('ko')).toBe('ko')
    expect(detectLocale('KO-kr')).toBe('ko')
  })

  it('falls back to English for anything else', () => {
    expect(detectLocale('en-US')).toBe('en')
    expect(detectLocale('ja-JP')).toBe('en')
    expect(detectLocale('')).toBe('en')
    expect(detectLocale(undefined)).toBe('en')
    expect(detectLocale(null)).toBe('en')
  })
})

describe('localeFromQuery', () => {
  it('reads ?lang=en or ?lang=ko', () => {
    expect(localeFromQuery('?lang=en')).toBe('en')
    expect(localeFromQuery('?x=1&lang=KO')).toBe('ko')
  })

  it('ignores a missing or unknown lang', () => {
    expect(localeFromQuery('')).toBeNull()
    expect(localeFromQuery('?lang=fr')).toBeNull()
    expect(localeFromQuery(undefined)).toBeNull()
  })
})

describe('setLocale', () => {
  it('switches the messages t() returns', () => {
    setLocale('en')
    expect(locale()).toBe('en')
    expect(t().appBar.save).toBe('Save')
    setLocale('ko')
    expect(t().appBar.save).toBe('저장')
  })
})

describe('messages', () => {
  it('have the same keys and shapes in every language', () => {
    expect(keyPaths(MESSAGES.en).sort()).toEqual(keyPaths(MESSAGES.ko).sort())
    expect(leafShapes(MESSAGES.en).sort()).toEqual(leafShapes(MESSAGES.ko).sort())
  })

  it('have no empty strings', () => {
    for (const messages of Object.values(MESSAGES)) {
      for (const shape of leafShapes(messages)) expect(shape).not.toMatch(/:array0$/)
    }
    const strings = (value: unknown): string[] =>
      typeof value === 'string' ? [value] : value && typeof value === 'object' ? Object.values(value).flatMap(strings) : []
    expect(strings(MESSAGES.en).every((s) => s.length > 0)).toBe(true)
  })

  it('keep the English text free of Korean', () => {
    const strings = (value: unknown): string[] =>
      typeof value === 'string'
        ? [value]
        : typeof value === 'function'
          ? [String(value)] // its source holds the template text
          : value && typeof value === 'object'
            ? Object.values(value).flatMap(strings)
            : []
    expect(strings(MESSAGES.en).filter((s) => /[가-힣]/.test(s))).toEqual([])
  })

  it('pluralise English counts', () => {
    expect(MESSAGES.en.sum.rowsAdded(1)).toBe('1 row added')
    expect(MESSAGES.en.sum.excluded(2)).toBe('2 non-numeric cells skipped')
    expect(MESSAGES.en.sum.appended(2, ' (1 row added)')).toBe('Added 2 summary rows below the table (1 row added)')
  })
})

describe('English rendering', () => {
  const grid = [
    ['Item', 'Effort'],
    ['Design', '2 m/d'],
    ['Build', '3 m/d'],
  ]

  it('labels summary rows in English', () => {
    setLocale('en')
    expect(summaryUpdate(grid, DEFAULT_EFFORT, ['sum', 'count'])?.rows).toEqual([
      ['Sum', '5M/D'],
      ['Count', '2'],
    ])
    const avg: KindValues = { kind: 'avg', cells: new Map([[1, '2.5M/D']]) }
    expect(planBelow(grid, 3, [avg])).toEqual([{ type: 'insert', row: 3, cells: ['Average', '2.5M/D'] }])
  })

  it('updates rows written in the other language in place, keeping their label', () => {
    setLocale('en')
    const korean = [...grid, ['합계', '1M/D']]
    expect(trailingOwnCount(korean)).toBe(1)
    const out = summaryUpdate(korean, DEFAULT_EFFORT, ['sum', 'avg'])
    expect(out?.replace).toBe(1)
    expect(out?.rows).toEqual([
      ['합계', '5M/D'],
      ['Average', '2.5M/D'],
    ])
  })

  it('titles the toolbar in English', () => {
    setLocale('en')
    const root = document.createElement('div')
    const inner = document.createElement('div')
    inner.className = 'top-bar-inner'
    for (let i = 0; i < 14; i += 1) {
      const b = document.createElement('button')
      b.className = 'top-bar-item'
      inner.append(b)
    }
    root.append(inner)
    applyTooltips(root)
    expect(root.querySelector('.top-bar-item')?.getAttribute('title')).toBe('Bold (Ctrl+B)')
  })

  it('names untitled documents in English', () => {
    setLocale('en')
    expect(suggestedFileName(emptyDoc())).toBe('Untitled.md')
  })

  it('shows the table context menu in English', () => {
    setLocale('en')
    const host = document.createElement('div')
    host.innerHTML = '<div class="ProseMirror"><table><tbody><tr><td>1</td></tr></tbody></table></div>'
    document.body.append(host)
    const teardown = installTableMenu(host, {
      sumKind: () => undefined,
      appendSummary: () => undefined,
      convert: () => undefined,
      edits: () => new Set(),
      edit: () => undefined,
      selectCellAt: () => undefined,
    })
    host.querySelector('td')!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))
    const labels = [...document.querySelectorAll('.table-menu-item > span:first-child')].map((el) => el.textContent)
    expect(labels).toEqual([
      'Insert row above',
      'Insert row below',
      'Insert column left',
      'Insert column right',
      'Delete rows',
      'Delete columns',
      'Sum',
      'Average',
      'Count',
      'Summary rows below table',
      'Unit converter…',
    ])
    teardown()
    host.remove()
  })
})
