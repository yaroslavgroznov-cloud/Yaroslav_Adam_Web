import type { SongStatus } from '../api/cabinets'

/** Статус бэкенда → подпись, знак и можно ли песню продолжить. */
export function songStatus(s: SongStatus): { key: string; tone: 'ok' | 'wait' | 'bad' | 'off'; open: boolean } {
  switch (s) {
    case 'done': return { key: 'songs.status_complete', tone: 'ok', open: false }
    case 'failed': return { key: 'songs.status_failed', tone: 'bad', open: false }
    case 'cancelled': return { key: 'tasks.status_cancelled', tone: 'off', open: false }
    case 'synthesis': return { key: 'songs.status_synthesizing', tone: 'wait', open: true }
    case 'pending': return { key: 'songs.processing', tone: 'wait', open: true }
    default: return { key: 'songs.status_lyrics_draft', tone: 'wait', open: true }
  }
}
