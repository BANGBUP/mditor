import { en } from './messages/en'
import { ko, type Messages } from './messages/ko'

export type { Messages }
export type Locale = 'ko' | 'en'

export const MESSAGES: Readonly<Record<Locale, Messages>> = Object.freeze({ ko, en })

/** Korean for a "ko…" language tag (ko, ko-KR), English for anything else. */
export function detectLocale(language: string | null | undefined): Locale {
  return typeof language === 'string' && language.trim().toLowerCase().startsWith('ko') ? 'ko' : 'en'
}

/** An explicit `?lang=en` / `?lang=ko` in the page URL, or null. */
export function localeFromQuery(search: string | null | undefined): Locale | null {
  if (typeof search !== 'string') return null
  const lang = new URLSearchParams(search).get('lang')?.trim().toLowerCase()
  return lang === 'ko' || lang === 'en' ? lang : null
}

function browserLanguage(): string | undefined {
  return typeof navigator === 'undefined' ? undefined : navigator.language
}

function pageQuery(): string | undefined {
  return typeof location === 'undefined' ? undefined : location.search
}

let current: Locale = localeFromQuery(pageQuery()) ?? detectLocale(browserLanguage())

/** The UI language: `?lang=` if given, else the browser/WebView language. */
export function locale(): Locale {
  return current
}

/** Overrides the detected language (tests). */
export function setLocale(next: Locale): void {
  current = next
}

/** UI text in the current language. Read it at use time, not at import time,
 *  so a locale override applies everywhere. */
export function t(): Messages {
  return MESSAGES[current]
}
