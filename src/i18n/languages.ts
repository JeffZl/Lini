export const languages = ['id', 'en', 'zh'] as const
export type Language = (typeof languages)[number]

export const defaultLanguage: Language = 'id'

/** Each language written in itself, so anyone can find their own. */
export const languageNames: Record<Language, string> = {
  id: 'Bahasa Indonesia',
  en: 'English',
  zh: '简体中文',
}

/** Tags for the page's lang attribute and for number and time formats. */
export const languageTags: Record<Language, string> = {
  id: 'id-ID',
  en: 'en-GB',
  zh: 'zh-Hans-CN',
}

export function isLanguage(value: unknown): value is Language {
  return languages.some((language) => language === value)
}

/** The saved choice wins, then the browser's order, then Indonesian. */
export function pickLanguage(saved: string | null, browser: readonly string[]): Language {
  if (isLanguage(saved)) return saved
  for (const tag of browser) {
    const base = tag.toLowerCase().split('-')[0]
    // Browsers used "in" for Indonesian before "id" became standard.
    const language = base === 'in' ? 'id' : base
    if (isLanguage(language)) return language
  }
  return defaultLanguage
}
