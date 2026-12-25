import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { readPreference, savePreference } from '@/lib/preferences'
import en from './en.json'
import id from './id.json'
import { defaultLanguage, isLanguage, languageTags, pickLanguage, type Language } from './languages'
import zh from './zh.json'

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation'
    resources: { translation: typeof id }
  }
}

/** The Chinese font is large, so it is only fetched when Chinese is shown. */
async function loadFont(language: Language) {
  if (language !== 'zh') return
  try {
    await import('@fontsource-variable/noto-sans-sc/index.css')
  } catch {
    // Offline or blocked: the device's own Chinese font is used instead.
  }
}

function applyLanguage(language: string) {
  if (!isLanguage(language)) return
  document.documentElement.lang = languageTags[language]
  void loadFont(language)
}

export function setLanguage(language: Language) {
  savePreference('language', language)
  void i18n.changeLanguage(language)
}

i18n.on('languageChanged', applyLanguage)

void i18n.use(initReactI18next).init({
  resources: { id: { translation: id }, en: { translation: en }, zh: { translation: zh } },
  lng: pickLanguage(readPreference('language'), navigator.languages),
  fallbackLng: defaultLanguage,
  interpolation: { escapeValue: false },
})

export default i18n
