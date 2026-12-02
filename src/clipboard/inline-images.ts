/** Resolves an image's `src` to a new value (e.g. a `data:` URI), or null to drop it. */
export type ImageResolver = (src: string) => Promise<string | null>

/**
 * Rewrites every `<img src>` in the HTML through `resolve`. A returned string
 * replaces the src (used to inline local images as base64 so they survive a
 * paste into another app); null removes the image. Images are resolved
 * independently and a resolver that throws drops only that one image, never
 * the whole copy.
 */
export async function inlineImages(html: string, resolve: ImageResolver): Promise<string> {
  const parsed = new DOMParser().parseFromString(html, 'text/html')
  const images = Array.from(parsed.querySelectorAll('img'))
  await Promise.all(
    images.map(async (img) => {
      const src = img.getAttribute('src') ?? ''
      try {
        const next = await resolve(src)
        if (next === null) img.remove()
        else img.setAttribute('src', next)
      } catch {
        img.remove()
      }
    }),
  )
  return parsed.body.innerHTML
}
