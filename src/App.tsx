// Внутренний вход Дома: адрес → экран. Порог (лендинг, цены, документы) открывает
// boot/public.tsx, сюда они не приходят (развилка в main.tsx).
// Управляющие панели Творца живут в privat.groznov.uk (02.07.2026); их старые
// адреса открывают чат.
import { lazy, Suspense, useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { ChatInterface } from './components/ChatInterface'
import { DomShell } from './dom/DomShell'
import { Wait } from './dom/kit'
import { entryRedirect, go, useLinks, useUrl } from './dom/nav'
import { useDarkMode } from './hooks/useDarkMode'
import { useFontScale } from './hooks/useFontScale'

const StolPanel = lazy(() => import('./components/StolPanel').then((m) => ({ default: m.StolPanel })))
const TasksPanel = lazy(() => import('./components/TasksPanel').then((m) => ({ default: m.TasksPanel })))
const PutPanel = lazy(() => import('./components/PutPanel').then((m) => ({ default: m.PutPanel })))
const CabinetsPanel = lazy(() => import('./components/CabinetsPanel').then((m) => ({ default: m.CabinetsPanel })))
const CabinetSessionPage = lazy(() => import('./components/CabinetSessionPage').then((m) => ({ default: m.CabinetSessionPage })))
const SongsPage = lazy(() => import('./components/SongsPage').then((m) => ({ default: m.SongsPage })))
const SongNewPage = lazy(() => import('./components/SongNewPage').then((m) => ({ default: m.SongNewPage })))
const ArchivePage = lazy(() => import('./components/ArchivePage').then((m) => ({ default: m.ArchivePage })))
const ModelPage = lazy(() => import('./components/ModelPage').then((m) => ({ default: m.ModelPage })))
const SoglasieUmolchaniya = lazy(() => import('./components/ModelPage').then((m) => ({ default: m.SoglasieUmolchaniya })))
const RodPanel = lazy(() => import('./components/RodPanel').then((m) => ({ default: m.RodPanel })))

function Screen({ path }: { path: string }): React.ReactElement {
  const { t } = useTranslation()
  if (path.startsWith('/chat')) return <ChatInterface />
  const cabinet = /^\/cabinets\/([^/]+)/.exec(path)?.[1]
  // Чат и Стол держат ровно высоту окна и сами рисуют оболочку.
  // /family/chat — старый адрес Стола, он остался в установленных приложениях.
  if (path.startsWith('/stol') || path.startsWith('/family/chat')) return <StolPanel />
  if (cabinet) return <CabinetSessionPage key={cabinet} slug={decodeURIComponent(cabinet)} />

  const [title, page] = path.startsWith('/tasks') ? [t('tasks.title'), <TasksPanel key="p" />]
    : path === '/rod' || path.startsWith('/rod/') ? [t('rod.title'), <RodPanel key="p" />]
      : path === '/put' || path.startsWith('/put/') ? [t('put.title'), <PutPanel key="p" />]
      : path === '/model' ? [t('modeli.title'), <ModelPage key="p" />]
      : path.startsWith('/songs/new') ? [t('song_new.title'), <SongNewPage key="p" />]
        : path.startsWith('/songs') ? [t('songs.title'), <SongsPage key="p" />]
          : path.startsWith('/archive') ? [t('archive.title'), <ArchivePage key="p" />]
            : path.startsWith('/cabinets') ? [t('cabinets.title'), <CabinetsPanel key="p" />]
              : ['', null]
  if (!page) return <ChatInterface />
  return <DomShell title={title as string}><Suspense fallback={<div className="page"><Wait /></div>}>{page}</Suspense></DomShell>
}

export default function App(): React.ReactElement {
  useFontScale()
  useDarkMode()
  useLinks()
  const url = useUrl()
  const redirect = entryRedirect(url)
  useEffect(() => { if (redirect) go(redirect, { replace: true }) }, [redirect])
  if (redirect) return <></>
  return (
    <Suspense fallback={<DomShell title="" fixed><div className="hush--mid"><Wait /></div></DomShell>}>
      <Screen path={url.pathname} />
      <SoglasieUmolchaniya />
    </Suspense>
  )
}
