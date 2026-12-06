import i18next from 'i18next'
import { initReactI18next } from 'react-i18next'
import hi from './locales/hi.json'
import mr from './locales/mr.json'
import gu from './locales/gu.json'

export const languages = { en: 'English', hi: 'हिन्दी', mr: 'मराठी', gu: 'ગુજરાતી' }
export type Language = keyof typeof languages

function readLanguage() {
  try { return localStorage.getItem('mahsr:language') }
  catch { return null }
}

const initial = readLanguage()
void i18next.use(initReactI18next).init({
  lng: initial && Object.hasOwn(languages, initial) ? initial : 'en',
  fallbackLng: 'en',
  resources: { en: { translation: {} }, hi: { translation: hi }, mr: { translation: mr }, gu: { translation: gu } },
  keySeparator: false,
  nsSeparator: false,
  interpolation: { escapeValue: false },
})

function persistLanguage(language: string) {
  document.documentElement.lang = language
  try { localStorage.setItem('mahsr:language', language) }
  catch { /* Use the language for this session when storage is unavailable. */ }
}
i18next.on('languageChanged', persistLanguage)
persistLanguage(i18next.language ?? 'en')
