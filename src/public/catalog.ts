// Кабинеты по четырём группам — порядок показа на лендинге и в ценах.
// Названия и описания берутся из словаря (cabinets_catalog.*), поэтому список
// виден сразу, без ожидания API; цены и доступность уточняет /public/cabinets.
export const CABINET_GROUPS: { titleKey: string; slugs: string[] }[] = [
  { titleKey: 'landing.cab_group_life_relations', slugs: ['career', 'couples', 'parenting'] },
  { titleKey: 'landing.cab_group_soul_body', slugs: ['psychology', 'body_reading', 'physiognomy', 'palmistry'] },
  { titleKey: 'landing.cab_group_dream_meaning', slugs: ['dream_book', 'esoteric'] },
  { titleKey: 'landing.cab_group_stars', slugs: ['astrology', 'natal_charts', 'horoscopes', 'numerology'] },
]

export const CLOSED_CABINETS = ['religion', 'medical', 'legal', 'investing']

// Рыночное издание (слово Творца 14.12.2026, ТЗ-СС-2026-12-13 v3): публичные
// страницы (лендинг, цены — их видит андеррайтер платёжного сервиса) не
// показывают студии под запретом Paddle AUP (кат. 14/15/10/2). Зеркало
// SKRYTO_NA_RYNKE в DRUG backend/app/services/cabinets_catalog.py. Творец и
// семья видят все студии в панели — её список отдаёт API по пользователю.
export const SKRYTO_NA_RYNKE = new Set([
  'astrology', 'horoscopes', 'natal_charts', 'numerology', 'esoteric', 'palmistry', 'physiognomy', 'body_reading',
  'medical', 'investing', 'legal',
])

export const RYNOK_GROUPS = CABINET_GROUPS
  .map((g) => ({ ...g, slugs: g.slugs.filter((s) => !SKRYTO_NA_RYNKE.has(s)) }))
  .filter((g) => g.slugs.length > 0)

export const RYNOK_CLOSED = CLOSED_CABINETS.filter((s) => !SKRYTO_NA_RYNKE.has(s))

export const ROOM_KEYS = [
  'vostochnoslavyanskaya', 'anglo_saxonskaya', 'romanskaya', 'germanskaya', 'vostochnoaziatskaya',
  'indoariyskaya', 'semitskaya', 'tyurkskaya', 'yugovostochnoaziatskaya', 'ellinskaya',
]
