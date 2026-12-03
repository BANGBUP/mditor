import { DEFAULT_FORMAT, type TextFormat } from '../../ipc/schemas'

export interface DecodedDocument {
  readonly text: string
  readonly format: TextFormat
  readonly lossy: boolean
}

const REPLACEMENT = '�'

function hasBom(bytes: Uint8Array, bom: readonly number[]): boolean {
  return bom.every((byte, index) => bytes[index] === byte)
}

function decodeStrictUtf8(bytes: Uint8Array): string | null {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return null
  }
}

/** Picks the encoding the way the native build does: BOM first, then valid
 *  UTF-8, then EUC-KR for legacy Korean files. Returns LF-normalised text with
 *  the original EOL/BOM/encoding recorded so a save can reproduce them. */
export function detectFormat(bytes: Uint8Array): DecodedDocument {
  if (hasBom(bytes, [0xff, 0xfe])) {
    return finish(new TextDecoder('utf-16le').decode(bytes.subarray(2)), 'utf-16le', true)
  }
  if (hasBom(bytes, [0xfe, 0xff])) {
    return finish(new TextDecoder('utf-16be').decode(bytes.subarray(2)), 'utf-16be', true)
  }
  if (hasBom(bytes, [0xef, 0xbb, 0xbf])) {
    return finish(new TextDecoder('utf-8').decode(bytes.subarray(3)), 'utf-8', true)
  }
  const utf8 = decodeStrictUtf8(bytes)
  if (utf8 !== null) return finish(utf8, 'utf-8', false)
  return finish(new TextDecoder('euc-kr').decode(bytes), 'euc-kr', false)
}

function finish(raw: string, encoding: TextFormat['encoding'], bom: boolean): DecodedDocument {
  const eol: TextFormat['eol'] = raw.includes('\r\n') ? 'crlf' : 'lf'
  const text = raw.replace(/\r\n?/g, '\n')
  return { text, format: { encoding, bom, eol }, lossy: text.includes(REPLACEMENT) }
}

/** Serialises the in-memory text back to bytes. The web build always writes
 *  UTF-8 (the browser has no encoder for UTF-16/EUC-KR), re-applying the
 *  recorded line ending and, for UTF-8 originals, the BOM. */
export function encodeDocument(text: string, format: TextFormat = DEFAULT_FORMAT): Uint8Array {
  const withEol = format.eol === 'crlf' ? text.replace(/\n/g, '\r\n') : text
  const body = new TextEncoder().encode(withEol)
  if (format.bom && format.encoding === 'utf-8') {
    const out = new Uint8Array(body.length + 3)
    out.set([0xef, 0xbb, 0xbf])
    out.set(body, 3)
    return out
  }
  return body
}

/** SHA-256 of the bytes as lowercase hex, for change detection. */
export async function hashBytes(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes as unknown as ArrayBuffer)
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}
