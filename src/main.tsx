import './index.css'
import './public/public.css'
import { emergencyCleanupServiceWorkers } from './boot/serviceWorker'
import { parseLegalPath, parsePublicPath } from './public/paths'

void emergencyCleanupServiceWorkers()

const root = document.getElementById('root')!
const { pathname } = window.location

// Два входа в один Дом: у порога — лёгкий, внутри — полный.
const entry = parsePublicPath(pathname) || parseLegalPath(pathname)
  ? import('./boot/public')
  : import('./boot/app')

entry
  .then((m) => m.boot(root))
  .catch((e: unknown) => console.error('[boot] не удалось открыть страницу:', e))
