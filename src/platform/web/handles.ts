/**
 * The browser has no OS file paths, so the web build invents stable string
 * "paths" and maps each to the File System Access handle (or the picked File,
 * in fallback mode) behind it. The controller keeps treating paths as opaque
 * keys exactly as it does on the desktop.
 */
export interface StoredFile {
  readonly name: string
  /** Present when the File System Access API granted a writable handle. */
  handle: FileSystemFileHandle | null
  /** The File captured at open time (fallback read source). */
  file: File | null
}

export interface Registry {
  /** Stores a file and returns a unique path for it. */
  put(entry: StoredFile): string
  /** Reserves a unique path for a not-yet-written save target. */
  reserve(name: string): string
  get(path: string): StoredFile | undefined
  has(path: string): boolean
}

export function createRegistry(): Registry {
  const map = new Map<string, StoredFile>()

  const uniquePath = (name: string): string => {
    const base = name.trim() === '' ? 'untitled.md' : name
    if (!map.has(base)) return base
    const dot = base.lastIndexOf('.')
    const stem = dot > 0 ? base.slice(0, dot) : base
    const ext = dot > 0 ? base.slice(dot) : ''
    for (let n = 2; ; n += 1) {
      const candidate = `${stem}~${n}${ext}`
      if (!map.has(candidate)) return candidate
    }
  }

  return {
    put(entry) {
      const path = uniquePath(entry.name)
      map.set(path, entry)
      return path
    },
    reserve(name) {
      const path = uniquePath(name)
      map.set(path, { name: path, handle: null, file: null })
      return path
    },
    get: (path) => map.get(path),
    has: (path) => map.has(path),
  }
}
