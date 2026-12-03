/** Where an image in a document should be loaded from. */
export type ImageSource =
  | { readonly kind: 'local'; readonly path: string }
  | { readonly kind: 'remote'; readonly url: string }
  | { readonly kind: 'inline'; readonly url: string }
  | { readonly kind: 'blocked' }

const BLOCKED: ImageSource = { kind: 'blocked' }
const DRIVE_PATH = /^[a-zA-Z]:[\\/]/
const SCHEME = /^[a-zA-Z][a-zA-Z0-9+.-]*:/

function safeDecode(text: string): string {
  try {
    return decodeURIComponent(text)
  } catch {
    return text
  }
}

/** Joins and normalises Windows paths, resolving `.` and `..`. */
export function joinPath(dir: string, rel: string): string {
  const parts = `${dir}\\${rel}`.split(/[\\/]+/)
  const isUnc = dir.startsWith('\\\\')
  const out: string[] = []
  for (const part of parts) {
    if (part === '' || part === '.') continue
    if (part === '..') {
      if (out.length > 1) out.pop()
      continue
    }
    out.push(part)
  }
  return (isUnc ? '\\\\' : '') + out.join('\\')
}

export function dirname(path: string): string {
  const idx = Math.max(path.lastIndexOf('\\'), path.lastIndexOf('/'))
  return idx < 0 ? '' : path.slice(0, idx)
}

export function basename(path: string): string {
  const idx = Math.max(path.lastIndexOf('\\'), path.lastIndexOf('/'))
  return path.slice(idx + 1)
}

/**
 * True when the normalised `path` sits inside `dir` (Windows, case-insensitive).
 * A fast pre-check for clipboard image inlining; the Rust side re-enforces it.
 */
export function isPathInside(dir: string, path: string): boolean {
  const clean = (p: string) => p.replace(/[\\/]+/g, '\\').replace(/\\+$/, '').toLowerCase()
  const base = clean(dir)
  const target = clean(path)
  if (base === '') return false
  return target === base || target.startsWith(`${base}\\`)
}

/** `\\server\share` (lower-cased) of a UNC path, or null. */
export function uncRoot(path: string): string | null {
  const match = /^[\\/]{2}([^\\/]+)[\\/]+([^\\/]+)/.exec(path)
  return match ? `\\\\${match[1]}\\${match[2]}`.toLowerCase() : null
}

/**
 * Network paths are only followed inside the share the document itself lives on:
 * merely touching `\\attacker\x` would send the user's Windows credentials there.
 */
function local(docPath: string | null, path: string): ImageSource {
  if (/^[\\/]{2}/.test(path)) {
    const root = uncRoot(path)
    if (root === null || root.startsWith('\\\\?') || root.startsWith('\\\\.')) return BLOCKED
    if (docPath === null || uncRoot(docPath) !== root) return BLOCKED
    return { kind: 'local', path: joinPath(path.replace(/^[\\/]{2}/, '\\\\'), '') }
  }
  return { kind: 'local', path: joinPath(path.slice(0, 2), path.slice(3)) }
}

export function resolveImageSrc(docPath: string | null, src: string, allowRemote: boolean): ImageSource {
  const value = src.trim()
  if (value === '') return BLOCKED
  if (/^data:image\//i.test(value) || /^blob:/i.test(value)) return { kind: 'inline', url: value }
  if (/^https:\/\//i.test(value)) return allowRemote ? { kind: 'remote', url: value } : BLOCKED
  if (/^file:\/\//i.test(value)) {
    const path = safeDecode(value.replace(/^file:\/\/\/?/i, ''))
    return DRIVE_PATH.test(path) ? local(docPath, path) : BLOCKED
  }
  const decoded = safeDecode(value.split(/[?#]/)[0])
  if (DRIVE_PATH.test(decoded) || /^[\\/]{2}/.test(decoded)) return local(docPath, decoded)
  if (SCHEME.test(value) || docPath === null) return BLOCKED
  const resolved = joinPath(dirname(docPath), decoded)
  return /^[\\/]{2}/.test(resolved) || DRIVE_PATH.test(resolved) ? local(docPath, resolved) : BLOCKED
}

const MIME_EXT: Readonly<Record<string, string>> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/bmp': 'bmp',
}

export function extensionForMime(mime: string): string | null {
  return MIME_EXT[mime.toLowerCase()] ?? null
}

/** Raster MIME type for a file extension (reverse of `extensionForMime`), or null. */
export function mimeForExtension(ext: string): string | null {
  const lower = ext.replace(/^\./, '').toLowerCase()
  for (const [mime, mapped] of Object.entries(MIME_EXT)) {
    if (mapped === lower) return mime
  }
  return lower === 'jpeg' ? 'image/jpeg' : null
}

/** Local-time stamp `YYYYMMDD-HHmmss` used for pasted image names. */
export function stamp(date: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return (
    `${date.getFullYear()}${p(date.getMonth() + 1)}${p(date.getDate())}-` +
    `${p(date.getHours())}${p(date.getMinutes())}${p(date.getSeconds())}`
  )
}
