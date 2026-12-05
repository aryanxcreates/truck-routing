import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { MapProvider } from 'react-map-gl/mapbox'

import App from '@/App'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import 'mapbox-gl/dist/mapbox-gl.css'
import '@/styles/index.css'

const queryClient = new QueryClient({
  defaultOptions: { queries: { refetchOnWindowFocus: false } },
})

const root = document.getElementById('root')
if (!root) throw new Error('Root element #root not found')

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <MapProvider>
        <TooltipProvider>
          <App />
          <Toaster position="top-center" richColors closeButton />
        </TooltipProvider>
      </MapProvider>
    </QueryClientProvider>
  </StrictMode>,
)
