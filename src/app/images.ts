import { api, capabilities } from '../platform'
import { dirname, extensionForMime, isPathInside, resolveImageSrc, stamp } from '../media/image-src'
import type { ImageResolver } from '../clipboard/inline-images'
import { t } from '../i18n'

export function toBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  const chunk = 0x8000
  let binary = ''
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

/** URL the webview should load for an image src written in the document. */
export function imageUrl(docPath: string | null, src: string, allowRemote: boolean): string {
  const source = resolveImageSrc(docPath, src, allowRemote)
  switch (source.kind) {
    case 'local':
      return api.fileUrl(source.path)
    case 'remote':
    case 'inline':
      return source.url
    case 'blocked':
      return ''
  }
}

/**
 * Reads a local image as a `data:` URI through the Rust side, which enforces
 * that it stays inside the document's folder, is a raster type and under the
 * size cap. Returns null (image dropped) when the path is null or refused.
 */
async function localDataUri(docPath: string | null, path: string): Promise<string | null> {
  if (docPath === null) return null
  if (!isPathInside(dirname(docPath), path)) return null
  try {
    return await api.readImage(docPath, path)
  } catch {
    return null
  }
}

/** Extracts the file path a webview asset URL points to, or null. */
function assetPath(url: string): string | null {
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null
    if (parsed.hostname !== 'asset.localhost') return null
    return decodeURIComponent(parsed.pathname.replace(/^\//, ''))
  } catch {
    return null
  }
}

/**
 * Resolver for a whole-document copy, where image srcs are the markdown values
 * (e.g. `assets/pic.png`). Local images become base64 `data:` URIs so they
 * survive a paste elsewhere; allowed remote/inline URLs are kept; the rest drop.
 */
export function documentImageResolver(docPath: string | null, allowRemote: boolean): ImageResolver {
  return async (src) => {
    const source = resolveImageSrc(docPath, src, allowRemote)
    switch (source.kind) {
      case 'local':
        return localDataUri(docPath, source.path)
      case 'remote':
        return source.url
      case 'inline':
        return /^data:image\//i.test(source.url) ? source.url : null
      case 'blocked':
        return null
    }
  }
}

/**
 * Resolver for a selection copy, where image srcs are already the resolved
 * webview URLs. Local asset-protocol images are read and inlined via Rust;
 * `data:image/` is kept; remote URLs follow the remote-images setting; anything
 * else (other schemes, `blob:`, non-image data URIs) is dropped.
 */
export function selectionImageResolver(docPath: string | null, allowRemote: boolean): ImageResolver {
  return async (src) => {
    const value = src.trim()
    if (value === '') return null
    if (/^data:image\//i.test(value)) return value
    if (/^data:/i.test(value) || /^blob:/i.test(value)) return null
    const path = assetPath(value)
    if (path !== null) return localDataUri(docPath, path)
    if (/^https:\/\//i.test(value)) return allowRemote ? value : null
    return null
  }
}

/**
 * Saves a pasted/dropped image to `<doc folder>/assets/` and returns the relative src.
 * `ensurePath` asks the user to save an untitled document first.
 */
export async function storeImage(file: File, ensurePath: () => Promise<string | null>): Promise<string> {
  const ext = extensionForMime(file.type)
  if (!ext) throw new Error(t().app.unsupportedImage(file.type))
  const data = toBase64(await file.arrayBuffer())
  // Inline backends (web) embed the image as a data URI, so no saved path is needed.
  if (capabilities.inlineImages) return api.saveImage('', data, ext, stamp(new Date()))
  const docPath = await ensurePath()
  if (!docPath) throw new Error(t().app.imageNeedsSave)
  return api.saveImage(docPath, data, ext, stamp(new Date()))
}
