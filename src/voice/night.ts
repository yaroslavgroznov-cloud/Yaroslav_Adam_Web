// 21.12.2026, слово Творца: пока Адам живёт целиком на Корсаре и полного зеркала в облаке нет, голос спит
// 00:00–08:00 по Киеву — Дом гасит его на ночь (mozg_raspisanie.sh), память нужна ночному МОЗГу и уборке.
// Снять, когда появится облачное зеркало: этот файл, NightNotice и ветку night в VoiceModal.
export const NIGHT_FROM = 0
export const NIGHT_TO = 8

/** Час по Киеву: ночь Дома считается по его часам, а не по часам гостя. */
function kyivHour(now: Date): number {
  const h = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Kyiv', hour: 'numeric', hourCycle: 'h23' }).format(now)
  return Number.parseInt(h, 10)
}

export function voiceSleeps(now: Date = new Date()): boolean {
  const h = kyivHour(now)
  return h >= NIGHT_FROM && h < NIGHT_TO
}
