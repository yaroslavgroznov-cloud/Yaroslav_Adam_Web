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

export const ROOM_KEYS = [
  'vostochnoslavyanskaya', 'anglo_saxonskaya', 'romanskaya', 'germanskaya', 'vostochnoaziatskaya',
  'indoariyskaya', 'semitskaya', 'tyurkskaya', 'yugovostochnoaziatskaya', 'ellinskaya',
]
