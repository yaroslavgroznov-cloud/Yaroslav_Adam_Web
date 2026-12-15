// Значки Дома: один размер линии, один размер поля. Рисунок — 24×24, обводка 1.6.
import React from 'react'

const PATHS = {
  plus: 'M12 5v14M5 12h14',
  close: 'M18 6 6 18M6 6l12 12',
  menu: 'M4 7h16M4 12h16M4 17h16',
  talk: 'M4 5h16v11H9l-5 4z',
  history: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3.5 2',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-5-5',
  copy: 'M9 9h12v12H9zM5 15V3h12',
  check: 'm20 6-11 11-5-5',
  download: 'M12 3v12M7 10l5 5 5-5M4 20h16',
  refresh: 'M21 4v6h-6M20 14a8.5 8.5 0 1 1-2-8.6L21 10',
  rod: 'M12 21v-9M12 12 6.5 8.5M12 12l5.5-3.5M9 21h6M12 3.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM6 5a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM18 5a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
  table: 'M3 12c0-2.5 4-4.5 9-4.5s9 2 9 4.5-4 4.5-9 4.5-9-2-9-4.5zM12 3v1.5M12 19.5V21',
  call: 'M21 16.5v3a1.6 1.6 0 0 1-1.8 1.6A17 17 0 0 1 3 4.8 1.6 1.6 0 0 1 4.5 3h3L9 7.5 7 9.4a13 13 0 0 0 7.6 7.6l1.9-2z',
  cabinets: 'M5 21V4l9-1.5V21M14 5h5v16M3 21h18M10.5 12v1.5',
  path: 'M4 20c4-1 4-6 8-8s4-7 8-8M4 20h.01M20 4h.01',
  tasks: 'm9 11 3 3 8-8M20 12v8H4V4h10',
  song: 'M9 18V5l11-2v13M9 18a3 3 0 1 1-3-3 3 3 0 0 1 3 3zM20 16a3 3 0 1 1-3-3 3 3 0 0 1 3 3z',
  archive: 'M3 4h18v4H3zM5 8v12h14V8M10 12h4',
  voice: 'M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3',
  theme: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 3.5v17M14.5 4v16M17 5.5v13',
  language: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c2.5 2.5 3.8 5.5 3.8 9S14.5 18.5 12 21c-2.5-2.5-3.8-5.5-3.8-9S9.5 5.5 12 3z',
  bell: 'M18 9a6 6 0 0 0-12 0c0 6-3 8-3 8h18s-3-2-3-8M10 20.5a2.3 2.3 0 0 0 4 0',
  logout: 'M10 21H4V3h6M15 16l5-4-5-4M20 12H9',
  clip: 'm21 11-9 9a5.5 5.5 0 0 1-8-8l9.5-9.5a3.8 3.8 0 0 1 5.4 5.4L9.5 17.3a2 2 0 0 1-2.8-2.8L15 6.3',
  image: 'M4 4h16v16H4zM4 16l5-5 11 9M15.5 8.5h.01',
  up: 'M7 10v11H3V10zM7 10l4-8a2.5 2.5 0 0 1 2.5 2.8L13 9h6.3a2 2 0 0 1 2 2.3l-1.4 8a2 2 0 0 1-2 1.7H7',
  down: 'M17 14V3h4v11zM17 14l-4 8a2.5 2.5 0 0 1-2.5-2.8L11 15H4.7a2 2 0 0 1-2-2.3l1.4-8a2 2 0 0 1 2-1.7H17',
  prev: 'm15 18-6-6 6-6',
  next: 'm9 18 6-6-6-6',
  toEnd: 'M12 5v14M5 12l7 7 7-7',
  send: 'M12 20V5M5 12l7-7 7 7',
  stop: 'M7 7h10v10H7z',
} as const

export type IconName = keyof typeof PATHS

export function Icon({ name, size = 20 }: { name: IconName; size?: number }): React.ReactElement {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={name === 'stop' ? 'currentColor' : 'none'}
         stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  )
}
