import { Truck } from 'lucide-react'
import type { ReactNode } from 'react'

interface AppShellProps {
  sidebar: ReactNode
  map: ReactNode
}

/** Header + scrollable sidebar + full-bleed map; on small screens the map stacks on top. */
export function AppShell({ sidebar, map }: AppShellProps) {
  return (
    <div className="flex h-dvh flex-col bg-muted/40">
      <header className="flex h-14 shrink-0 items-center gap-2.5 border-b bg-background px-4">
        <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <Truck className="size-4.5" aria-hidden />
        </span>
        <div className="leading-tight">
          <h1 className="text-sm font-semibold">SafeTruckRouting</h1>
          <p className="text-xs text-muted-foreground">Weather-aware truck routing</p>
        </div>
      </header>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
        <section
          aria-label="Map"
          className="relative h-[60vh] shrink-0 lg:order-last lg:h-auto lg:flex-1"
        >
          {map}
        </section>
        <aside
          aria-label="Trip planner"
          className="flex flex-col gap-4 p-4 *:shrink-0 lg:w-[400px] lg:shrink-0 lg:overflow-y-auto lg:border-r lg:bg-background"
        >
          {sidebar}
        </aside>
      </div>
    </div>
  )
}
