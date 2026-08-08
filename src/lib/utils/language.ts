/**
 * Localized human-readable language name resolution.
 * Maps 2/3 letter language codes (ISO 639-1 / 639-2) to localized display strings.
 */

const LANGUAGE_NAME_MAP: Record<string, { en: string; tr: string }> = {
  eng: { en: 'English', tr: 'İngilizce' },
  en: { en: 'English', tr: 'İngilizce' },
  enm: { en: 'Middle English', tr: 'Orta İngilizce' },
  tur: { en: 'Turkish', tr: 'Türkçe' },
  tr: { en: 'Turkish', tr: 'Türkçe' },
  spa: { en: 'Spanish', tr: 'İspanyolca' },
  es: { en: 'Spanish', tr: 'İspanyolca' },
  por: { en: 'Portuguese', tr: 'Portekizce' },
  pt: { en: 'Portuguese', tr: 'Portekizce' },
  gre: { en: 'Greek', tr: 'Yunanca' },
  ell: { en: 'Greek', tr: 'Yunanca' },
  el: { en: 'Greek', tr: 'Yunanca' },
  fra: { en: 'French', tr: 'Fransızca' },
  fre: { en: 'French', tr: 'Fransızca' },
  fr: { en: 'French', tr: 'Fransızca' },
  deu: { en: 'German', tr: 'Almanca' },
  ger: { en: 'German', tr: 'Almanca' },
  de: { en: 'German', tr: 'Almanca' },
  ita: { en: 'Italian', tr: 'İtalyanca' },
  it: { en: 'Italian', tr: 'İtalyanca' },
  rus: { en: 'Russian', tr: 'Rusça' },
  ru: { en: 'Russian', tr: 'Rusça' },
  zho: { en: 'Chinese', tr: 'Çince' },
  chi: { en: 'Chinese', tr: 'Çince' },
  zh: { en: 'Chinese', tr: 'Çince' },
  jpn: { en: 'Japanese', tr: 'Japonca' },
  ja: { en: 'Japanese', tr: 'Japonca' },
  ara: { en: 'Arabic', tr: 'Arapça' },
  ar: { en: 'Arabic', tr: 'Arapça' },
  lat: { en: 'Latin', tr: 'Latince' },
  la: { en: 'Latin', tr: 'Latince' },
};

export function formatLanguageName(code: string | null | undefined, isTr: boolean): string | null {
  if (!code || !code.trim()) return null;
  const cleaned = code.trim().toLowerCase();
  const match = LANGUAGE_NAME_MAP[cleaned];

  if (match) {
    return isTr ? match.tr : match.en;
  }

  if (cleaned.length <= 4) {
    return cleaned.toUpperCase();
  }
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}
