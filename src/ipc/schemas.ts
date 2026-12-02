import { z } from 'zod'

export const textFormatSchema = z.object({
  encoding: z.enum(['utf-8', 'utf-16le', 'utf-16be', 'euc-kr']),
  bom: z.boolean(),
  eol: z.enum(['lf', 'crlf']),
})
export type TextFormat = z.infer<typeof textFormatSchema>

export const DEFAULT_FORMAT: TextFormat = { encoding: 'utf-8', bom: false, eol: 'lf' }

export const docPayloadSchema = z.object({
  path: z.string(),
  text: z.string(),
  format: textFormatSchema,
  hash: z.string(),
  lossy: z.boolean(),
})
export type DocPayload = z.infer<typeof docPayloadSchema>

export const settingsSchema = z.object({
  version: z.number().int(),
  remoteImages: z.boolean(),
  theme: z.enum(['light', 'dark']),
})
export type Settings = z.infer<typeof settingsSchema>

export const DEFAULT_SETTINGS: Settings = { version: 1, remoteImages: true, theme: 'light' }

export const dataLocationSchema = z.object({ dir: z.string(), portable: z.boolean() })
export type DataLocation = z.infer<typeof dataLocationSchema>

export const associationSchema = z.enum(['registered', 'stale', 'none'])
export type AssociationStatus = z.infer<typeof associationSchema>

export const docChangedSchema = z.object({ path: z.string(), exists: z.boolean() })
export type DocChanged = z.infer<typeof docChangedSchema>

export const appErrorSchema = z.object({ code: z.string(), message: z.string() })
export type AppErrorPayload = z.infer<typeof appErrorSchema>

/** Normalises anything thrown by `invoke` into `{ code, message }`. */
export function toAppError(error: unknown): AppErrorPayload {
  const parsed = appErrorSchema.safeParse(error)
  if (parsed.success) return parsed.data
  const message = error instanceof Error ? error.message : String(error)
  return { code: 'unknown', message }
}
