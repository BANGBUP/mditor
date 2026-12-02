import { align } from './align'
import { splitFrontmatter } from './frontmatter'
import { splitBlocks, type Block, type SplitDoc } from './split'

/**
 * Builds the markdown to write to disk so that only what the user changed differs
 * from the original file.
 *
 * - original: the exact file text (LF line endings) that was loaded.
 * - baseline: what the WYSIWYG editor serialised right after loading `original`'s body.
 * - current:  what the editor serialises now.
 *
 * Blocks the user did not touch are written back from the original source;
 * link reference definitions (which the editor inlines and drops) are kept too.
 * If stitching original and editor text together would change the block structure,
 * the editor's own output is used instead (correct, just less faithful).
 */
export function preserveMarkdown(original: string, baseline: string, current: string): string {
  if (current === baseline) return original
  const { frontmatter, body } = splitFrontmatter(original)
  const currentDoc = splitBlocks(current)
  const merged = mergeBody(splitBlocks(body), splitBlocks(baseline), currentDoc)
  return frontmatter + (merged ?? current)
}

/** Block types the editor cannot show; kept from the source when unmatched. */
const KEEP_WHEN_UNMATCHED = new Set(['definition'])

/** Letters and digits only: survives the editor's escaping and marker changes. */
export function fingerprint(text: string): string {
  return text.replace(/[^\p{L}\p{N}]/gu, '')
}

interface Keyed extends Block {
  readonly fp: string
}

const keyed = (blocks: readonly Block[]): Keyed[] => blocks.map((b) => ({ ...b, fp: fingerprint(b.text) }))

/** Score for matching an original block to the editor's rendition of it. */
const SOURCE_EXACT = 3
function sourceScore(s: Keyed, b: Keyed): number {
  if (s.type !== b.type) return 0
  return s.fp === b.fp ? SOURCE_EXACT : 1
}

function textScore(b: Block, c: Block): number {
  return b.text === c.text ? 1 : 0
}

/** One emitted block: its text plus where it came from. */
interface Piece {
  readonly text: string
  readonly sourceIndex?: number
  readonly currentIndex?: number
}

function mergeBody(source: SplitDoc, baseline: SplitDoc, current: SplitDoc): string | null {
  const sourceOf = new Map<number, number>()
  for (const [s, b] of align(keyed(source.blocks), keyed(baseline.blocks), sourceScore, SOURCE_EXACT)) {
    sourceOf.set(b, s)
  }
  const matchedSource = new Set(sourceOf.values())
  const unchanged = new Map<number, number>()
  for (const [b, c] of align(baseline.blocks, current.blocks, textScore, 1)) {
    const s = sourceOf.get(b)
    if (s !== undefined) unchanged.set(c, s)
  }

  const pieces = collectPieces(source, current, unchanged, matchedSource)
  const text = assemble(pieces, source, current)
  return splitBlocks(text).blocks.length === pieces.length ? text : null
}

function collectPieces(
  source: SplitDoc,
  current: SplitDoc,
  unchanged: ReadonlyMap<number, number>,
  matchedSource: ReadonlySet<number>,
): Piece[] {
  const orphans =
    current.blocks.length === 0
      ? []
      : source.blocks
          .map((block, index) => ({ block, index }))
          .filter(({ block, index }) => !matchedSource.has(index) && KEEP_WHEN_UNMATCHED.has(block.type))
  const pieces: Piece[] = []
  let nextOrphan = 0
  const flushOrphansBefore = (limit: number) => {
    while (nextOrphan < orphans.length && orphans[nextOrphan].index < limit) {
      const { block, index } = orphans[nextOrphan++]
      pieces.push({ text: block.text, sourceIndex: index })
    }
  }

  current.blocks.forEach((block, c) => {
    const s = unchanged.get(c)
    if (s === undefined) {
      pieces.push({ text: block.text, currentIndex: c })
      return
    }
    flushOrphansBefore(s)
    pieces.push({ text: source.blocks[s].text, sourceIndex: s, currentIndex: c })
  })
  flushOrphansBefore(Number.POSITIVE_INFINITY)
  return pieces
}

function assemble(pieces: readonly Piece[], source: SplitDoc, current: SplitDoc): string {
  if (pieces.length === 0) return current.lead + current.tail
  const first = pieces[0]
  const last = pieces[pieces.length - 1]
  const lead = first.sourceIndex === 0 ? source.lead : ''
  const lastSource = source.blocks.length - 1
  const tail =
    last.sourceIndex === lastSource ? source.tail : source.tail.includes('\n') || current.tail.includes('\n') ? '\n' : ''

  const body = pieces
    .map((piece, i) => (i === 0 ? piece.text : separator(pieces[i - 1], piece, source, current) + piece.text))
    .join('')
  return lead + body + tail
}

function separator(prev: Piece, next: Piece, source: SplitDoc, current: SplitDoc): string {
  if (prev.sourceIndex !== undefined && next.sourceIndex === prev.sourceIndex + 1) {
    return source.gaps[prev.sourceIndex]
  }
  if (prev.currentIndex !== undefined && next.currentIndex === prev.currentIndex + 1) {
    return current.gaps[prev.currentIndex]
  }
  return '\n\n'
}
