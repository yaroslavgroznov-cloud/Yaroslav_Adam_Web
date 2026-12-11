// Вход внутрь Дома: чат, кабинеты, Стол. Публичные страницы — boot/public.tsx.
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

import App from '../App'
import { initI18n } from '../i18n'
import { registerServiceWorker } from './serviceWorker'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
    mutations: {
      retry: 0,
    },
  },
})

export async function boot(root: HTMLElement): Promise<void> {
  registerServiceWorker()
  await initI18n()
  // SPA-fallback отдаёт index.html с пререндером лендинга — здесь он не нужен.
  root.replaceChildren()
  document.documentElement.classList.remove('not-public')
  createRoot(root).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>
    </StrictMode>,
  )
}
