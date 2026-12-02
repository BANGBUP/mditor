import { describe, expect, it } from 'vitest'
import { preserveMarkdown, fingerprint } from '../../../src/preserve/merge'
import { splitFrontmatter } from '../../../src/preserve/frontmatter'
import { normalize } from '../helpers/milkdown'

const KITCHEN_SINK = [
  '---',
  'title: 테스트',
  '---',
  '',
  'Setext 제목',
  '===========',
  '',
  '- [ ] 할 일',
  '- [x] 끝난 일',
  '',
  '첫 문단에 [참조 링크][ref]와 __굵게__ 가 있다.',
  '',
  '| 이름 | 값 |',
  '|:--|--:|',
  '| a | 1 |',
  '',
  '    들여쓴 코드',
  '',
  '1) 하나',
  '2) 둘',
  '',
  'line one  ',
  'line two',
  '',
  '[ref]: https://example.com',
  '',
].join('\n')

/** Simulates a user session: load, edit the editor's markdown, serialise again. */
async function session(original: string, edit: (md: string) => string) {
  const body = splitFrontmatter(original).body
  const baseline = await normalize(body)
  const current = await normalize(edit(baseline))
  return { baseline, current, saved: preserveMarkdown(original, baseline, current) }
}

describe('preserveMarkdown', () => {
  it('returns the original bytes when nothing changed', async () => {
    const { saved, baseline } = await session(KITCHEN_SINK, (md) => md)
    expect(baseline).not.toBe(splitFrontmatter(KITCHEN_SINK).body) // the editor does normalise
    expect(saved).toBe(KITCHEN_SINK)
  })

  it('rewrites only the edited paragraph', async () => {
    const { saved } = await session(KITCHEN_SINK, (md) => md.replace('1. 하나', '1. 하나 수정'))
    expect(saved).toBe(KITCHEN_SINK.replace('1) 하나\n2) 둘', '1. 하나 수정\n2. 둘'))
  })

  it('keeps reference definitions the editor drops, even when their paragraph is edited', async () => {
    const { saved } = await session(KITCHEN_SINK, (md) => md.replace('첫 문단에', '바뀐 문단에'))
    expect(saved).toContain('[ref]: https://example.com')
    expect(saved).toContain('바뀐 문단에')
    expect(saved).toContain('- [ ] 할 일')
    expect(saved).toContain('Setext 제목\n===========')
    expect(saved.startsWith('---\ntitle: 테스트\n---\n')).toBe(true)
  })

  it('handles a deleted block', async () => {
    const { saved } = await session(KITCHEN_SINK, (md) => md.replace(/\| 이름[\s\S]*?\| a +\| +1 \|\n\n/, ''))
    expect(saved).not.toContain('| 이름')
    expect(saved).toContain('    들여쓴 코드')
    expect(saved).toContain('- [x] 끝난 일\n\n첫 문단에')
  })

  it('handles blocks inserted at the start, middle and end', async () => {
    const original = 'alpha\n\n* one\n\nomega\n'
    const { saved } = await session(original, (md) =>
      `new start\n\n${md.replace('* one', '* one\n\ninserted')}\nnew end\n`,
    )
    expect(saved).toBe('new start\n\nalpha\n\n* one\n\ninserted\n\nomega\n\nnew end\n')
  })

  it('writes the editor output for a document that was empty', async () => {
    const { saved } = await session('', () => '# 제목\n')
    expect(saved).toBe('# 제목\n')
  })

  it('returns an empty document when everything was deleted', async () => {
    const { saved } = await session('a\n\nb\n', () => '')
    expect(saved.trim()).toBe('')
  })

  it('keeps a file without final newline that way when the last block is untouched', async () => {
    const { saved } = await session('first\n\nlast', (md) => md.replace('first', 'changed'))
    expect(saved).toBe('changed\n\nlast')
  })
})

describe('preserveMarkdown safety', () => {
  it('falls back to the editor output when stitching would change the structure', async () => {
    // An unclosed fence swallows everything after it; appending raw text would land inside the code block.
    const original = 'intro\n\n```js\ncode'
    const { saved, current } = await session(original, (md) => `${md}\n\nafter\n`)
    expect(saved).toBe(current)
  })

  it('does not resurrect definitions when the user deleted everything', () => {
    const original = 'para [a][r]\n\n[r]: http://x\n'
    expect(preserveMarkdown(original, 'para [a](http://x)\n', '')).toBe('')
  })

  it('never duplicates a block whose type the editor changed', () => {
    const original = '<div>\nhi\n</div>\n\npara\n'
    const saved = preserveMarkdown(original, 'hi\n\npara\n', 'hi\n\npara edited\n')
    expect(saved.match(/hi/g)?.length).toBe(1)
  })
})

describe('fingerprint', () => {
  it('keeps only letters and digits', () => {
    expect(fingerprint('**굵게** a\\*b 1.')).toBe('굵게ab1')
  })
})
