import { useEffect, useMemo, useState } from 'react'
import { Layer, Source, useMap } from 'react-map-gl/mapbox'

import { heatmapPaint, heatmapToGeoJson, type HeatmapMetric, weightExpression } from '@/lib/heatmap'
import { LAYER_IDS } from '@/lib/map'
import type { Heatmap } from '@/types/api'

interface HeatmapLayerProps {
  heatmap: Heatmap
  metric: HeatmapMetric
  hour: number
  visible: boolean
}

/**
 * The GeoJSON (every hour of every metric) is uploaded once per heatmap. Changing the hour or
 * metric only swaps the `heatmap-weight` expression with `setPaintProperty`, batched to one
 * call per animation frame, so dragging the slider never re-sends data to the GPU.
 */
export function HeatmapLayer({ heatmap, metric, hour, visible }: HeatmapLayerProps) {
  const { current: map } = useMap()
  const data = useMemo(() => heatmapToGeoJson(heatmap), [heatmap])
  // Paint React manages: fixed per heatmap. The weight is then driven imperatively below.
  const [initial] = useState({ metric, hour })
  const paint = useMemo(
    () => heatmapPaint(heatmap, initial.metric, initial.hour),
    [heatmap, initial],
  )

  useEffect(() => {
    if (!map) return
    const frame = requestAnimationFrame(() => {
      if (map.getLayer(LAYER_IDS.heatmap)) {
        map
          .getMap()
          .setPaintProperty(LAYER_IDS.heatmap, 'heatmap-weight', weightExpression(metric, hour))
      }
    })
    return () => {
      cancelAnimationFrame(frame)
    }
  }, [map, metric, hour, data])

  return (
    <Source id="weather-heatmap" type="geojson" data={data}>
      <Layer
        id={LAYER_IDS.heatmap}
        type="heatmap"
        beforeId={LAYER_IDS.routeCasing}
        layout={{ visibility: visible ? 'visible' : 'none' }}
        paint={paint}
      />
    </Source>
  )
}
