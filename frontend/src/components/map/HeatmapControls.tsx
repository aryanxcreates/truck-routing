import {
  CloudRain,
  Loader2,
  Pause,
  Play,
  RotateCw,
  ShieldAlert,
  Snowflake,
  Wind,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

import { HeatmapLegend } from '@/components/map/HeatmapLegend'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { HEATMAP_MAX_HOUR } from '@/lib/constants'
import { formatDayTime } from '@/lib/format'
import { HEATMAP_METRICS, type HeatmapMetric } from '@/lib/heatmap'

const METRIC_ICONS: Record<HeatmapMetric, LucideIcon> = {
  risk: ShieldAlert,
  wind: Wind,
  rain: CloudRain,
  snow: Snowflake,
}

interface HeatmapControlsProps {
  times: string[] | undefined
  hour: number
  onHourChange: (hour: number) => void
  metric: HeatmapMetric
  onMetricChange: (metric: HeatmapMetric) => void
  visible: boolean
  onVisibleChange: (visible: boolean) => void
  playing: boolean
  onTogglePlay: () => void
  isLoading: boolean
  isError: boolean
  onRetry: () => void
}

function isMetric(value: string): value is HeatmapMetric {
  return value in HEATMAP_METRICS
}

export function HeatmapControls({
  times,
  hour,
  onHourChange,
  metric,
  onMetricChange,
  visible,
  onVisibleChange,
  playing,
  onTogglePlay,
  isLoading,
  isError,
  onRetry,
}: HeatmapControlsProps) {
  const time = times?.[hour]
  const ready = Boolean(times) && !isLoading

  return (
    <div className="w-full space-y-2.5 rounded-xl bg-background/95 p-3 text-sm shadow-lg ring-1 ring-foreground/10 backdrop-blur">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Switch
            id="heatmap-visible"
            checked={visible}
            onCheckedChange={onVisibleChange}
            disabled={!ready}
          />
          <Label htmlFor="heatmap-visible" className="font-medium">
            Weather heatmap
          </Label>
        </div>
        {isLoading && (
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground" role="status">
            <Loader2 className="size-3.5 animate-spin" aria-hidden /> Loading forecast…
          </span>
        )}
        {isError && (
          <Button variant="ghost" size="xs" onClick={onRetry}>
            <RotateCw aria-hidden /> Heatmap failed, retry
          </Button>
        )}
        {ready && time && (
          <span className="text-xs font-medium tabular-nums" aria-live="polite">
            +{hour}h · {formatDayTime(time)}
          </span>
        )}
      </div>

      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="icon-sm"
          onClick={onTogglePlay}
          disabled={!ready || !visible}
          aria-label={playing ? 'Pause forecast animation' : 'Play forecast animation'}
        >
          {playing ? <Pause aria-hidden /> : <Play aria-hidden />}
        </Button>
        <Slider
          min={0}
          max={HEATMAP_MAX_HOUR}
          step={1}
          value={[hour]}
          onValueChange={([value]) => {
            if (value !== undefined) onHourChange(value)
          }}
          disabled={!ready || !visible}
          aria-label="Forecast hour after departure"
          className="flex-1"
        />
      </div>

      <ToggleGroup
        type="single"
        variant="outline"
        size="sm"
        spacing={0}
        className="w-full"
        value={metric}
        onValueChange={(value) => {
          if (isMetric(value)) onMetricChange(value)
        }}
        disabled={!ready || !visible}
        aria-label="Heatmap metric"
      >
        {(Object.keys(HEATMAP_METRICS) as HeatmapMetric[]).map((key) => {
          const Icon = METRIC_ICONS[key]
          return (
            <ToggleGroupItem key={key} value={key} className="flex-1">
              <Icon aria-hidden />
              <span className="max-sm:sr-only">{HEATMAP_METRICS[key].label}</span>
            </ToggleGroupItem>
          )
        })}
      </ToggleGroup>

      <HeatmapLegend metric={metric} />
    </div>
  )
}
