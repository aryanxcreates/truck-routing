import { useEffect, useState } from 'react'

import { HeatmapControls } from '@/components/map/HeatmapControls'
import { HeatmapLayer } from '@/components/map/HeatmapLayer'
import { HEATMAP_MAX_HOUR, HEATMAP_PLAY_INTERVAL_MS } from '@/lib/constants'
import type { HeatmapMetric } from '@/lib/heatmap'
import type { Heatmap } from '@/types/api'

interface WeatherHeatmapProps {
  heatmap: Heatmap | undefined
  isLoading: boolean
  isError: boolean
  onRetry: () => void
}

/**
 * Owns the slider/metric/playback state so that dragging re-renders only the heatmap
 * subtree, never the routes, checkpoints or sidebar.
 */
export function WeatherHeatmap({ heatmap, isLoading, isError, onRetry }: WeatherHeatmapProps) {
  const [hour, setHour] = useState(0)
  const [metric, setMetric] = useState<HeatmapMetric>('risk')
  const [visible, setVisible] = useState(true)
  const [playing, setPlaying] = useState(false)

  useEffect(() => {
    if (!playing) return
    const timer = window.setInterval(() => {
      setHour((current) => (current >= HEATMAP_MAX_HOUR ? 0 : current + 1))
    }, HEATMAP_PLAY_INTERVAL_MS)
    return () => {
      window.clearInterval(timer)
    }
  }, [playing])

  return (
    <>
      {heatmap && <HeatmapLayer heatmap={heatmap} metric={metric} hour={hour} visible={visible} />}
      <div className="absolute inset-x-2.5 bottom-8 sm:left-auto sm:w-[26rem] lg:right-auto lg:left-1/2 lg:-translate-x-1/2">
        <HeatmapControls
          times={heatmap?.times}
          hour={hour}
          onHourChange={(next) => {
            setPlaying(false)
            setHour(next)
          }}
          metric={metric}
          onMetricChange={setMetric}
          visible={visible}
          onVisibleChange={(next) => {
            setVisible(next)
            if (!next) setPlaying(false)
          }}
          playing={playing}
          onTogglePlay={() => {
            setPlaying((current) => !current)
          }}
          isLoading={isLoading}
          isError={isError}
          onRetry={onRetry}
        />
      </div>
    </>
  )
}
