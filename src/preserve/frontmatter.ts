/** YAML (---) or TOML (+++) front matter at the very start of a document. */
const FRONTMATTER = /^(---|\+\+\+)\r?\n([\s\S]*?)\r?\n\1[ \t]*(?:\r?\n|$)/
/** A `key:` (YAML) or `key =` (TOML) line, so a leading `---` rule is not mistaken for front matter. */
const KEY_LINE = /^[ \t]*[\w"'-][^\n]*?[ \t]*(?::|=)/m

export interface FrontmatterSplit {
  /** Front matter text including its closing fence line break, or '' when absent. */
  readonly frontmatter: string
  readonly body: string
}

export function splitFrontmatter(text: string): FrontmatterSplit {
  const match = FRONTMATTER.exec(text)
  if (!match || !KEY_LINE.test(match[2])) return { frontmatter: '', body: text }
  return { frontmatter: match[0], body: text.slice(match[0].length) }
}
