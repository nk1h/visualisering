import type { EChartsOption } from 'echarts'
import type { Dataset } from './types'

export type ChartType = 'line' | 'bar' | 'pie' | 'bubble'
export type Agg = 'sum' | 'avg' | 'count' | 'first'

export interface ChartConfig {
  type: ChartType
  /** X axis / pie category column. */
  x: string
  /** Value column(s). Line/bar allow several; pie/bubble use the first. */
  y: string[]
  /** Bubble only: column mapped to bubble size. */
  size: string | null
  /** Bubble only: optional column used to split into colored series. */
  group: string | null
  /** How to combine rows that share the same X value. */
  agg: Agg
  /** Line only: fill the area under the line. */
  area: boolean
}

/** Parse a cell value as a number, tolerating surrounding whitespace. */
export function toNumber(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (v == null) return null
  const s = String(v).trim()
  if (s === '') return null
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}

/** Pick sensible defaults for a freshly loaded dataset. */
export function defaultConfig(ds: Dataset): ChartConfig {
  const numeric = ds.columns.filter((c) => c.type === 'number').map((c) => c.name)
  const dates = ds.columns.filter((c) => c.type === 'date').map((c) => c.name)
  const first = ds.columns[0]?.name ?? ''
  const x = dates[0] ?? numeric[0] ?? first
  const y = numeric.filter((n) => n !== x).slice(0, 3)
  if (y.length === 0 && numeric.includes(x)) y.push(x)
  return {
    type: dates.length > 0 || numeric.length > 1 ? 'line' : 'bar',
    x,
    y,
    size: numeric.find((n) => n !== x && !y.includes(n)) ?? null,
    group:
      ds.columns.find((c) => c.type === 'category' && c.name !== x)?.name ?? null,
    agg: 'sum',
    area: false,
  }
}

/**
 * When the user switches diagram type, fix up column choices that no longer
 * make sense (e.g. a date column can't be a bubble chart's numeric X axis).
 */
export function adjustForType(
  ds: Dataset,
  cfg: ChartConfig,
  type: ChartType,
): Partial<ChartConfig> {
  const numeric = ds.columns.filter((c) => c.type === 'number').map((c) => c.name)
  const patch: Partial<ChartConfig> = { type }
  if (type === 'bubble') {
    const y0 = numeric.find((n) => n !== cfg.x) ?? numeric[0] ?? cfg.y[0]
    const x = numeric.find((n) => n !== y0) ?? cfg.x
    patch.x = x
    patch.y = [y0]
    if (cfg.size && !numeric.includes(cfg.size)) patch.size = null
  } else if (type === 'pie') {
    if (!cfg.y[0] || !numeric.includes(cfg.y[0])) {
      patch.y = [numeric.find((n) => n !== cfg.x) ?? numeric[0] ?? '']
    }
  } else if (cfg.y.filter(Boolean).length === 0) {
    const ys = numeric.filter((n) => n !== cfg.x).slice(0, 3)
    if (ys.length > 0) patch.y = ys
  }
  return patch
}

/** Returns a human-readable problem with the config, or null if it's usable. */
export function configError(cfg: ChartConfig): string | null {
  if (!cfg.x) return 'Choose an X-axis column.'
  if (cfg.y.filter(Boolean).length === 0) return 'Choose at least one value column.'
  if (cfg.type === 'bubble' && cfg.x === cfg.y[0])
    return 'For a bubble chart, X and value must be different columns.'
  return null
}

interface AggPoint {
  label: string
  sortKey: number
  values: number[]
}

/** Group rows by the X column and collect the Y values of each group. */
function aggregate(
  rows: Record<string, unknown>[],
  xKey: string,
  yKey: string,
  agg: Agg,
): AggPoint[] {
  const map = new Map<string, AggPoint>()
  rows.forEach((row, i) => {
    const raw = row[xKey]
    const label = raw == null || String(raw) === '' ? '(blank)' : String(raw)
    let entry = map.get(label)
    if (!entry) {
      entry = { label, sortKey: i, values: [] }
      map.set(label, entry)
    }
    const y = toNumber(row[yKey])
    if (y !== null) entry.values.push(y)
  })
  const points = [...map.values()]
  // Sort numerically or chronologically when every label allows it,
  // otherwise keep first-seen order.
  const asNum = points.map((p) => Number(p.label))
  if (points.every((p, i) => p.label !== '(blank)' && Number.isFinite(asNum[i]))) {
    points.forEach((p, i) => {
      p.sortKey = asNum[i]
    })
    points.sort((a, b) => a.sortKey - b.sortKey)
  } else {
    const asDate = points.map((p) => Date.parse(p.label))
    if (points.every((p, i) => p.label !== '(blank)' && !Number.isNaN(asDate[i]))) {
      points.forEach((p, i) => {
        p.sortKey = asDate[i]
      })
      points.sort((a, b) => a.sortKey - b.sortKey)
    }
  }
  void agg
  return points
}

function aggValue(values: number[], agg: Agg): number {
  if (values.length === 0) return 0
  if (agg === 'count') return values.length
  if (agg === 'first') return values[0]
  const sum = values.reduce((a, b) => a + b, 0)
  return agg === 'avg' ? sum / values.length : sum
}

const TOOLBOX = {
  feature: {
    saveAsImage: { title: 'Save as PNG' },
    dataZoom: { title: { zoom: 'Zoom', back: 'Reset zoom' } },
    restore: { title: 'Reset chart' },
  },
} as const

/** Build the full ECharts option for a dataset + user config. */
export function buildOption(ds: Dataset, cfg: ChartConfig): EChartsOption {
  switch (cfg.type) {
    case 'pie':
      return pieOption(ds, cfg)
    case 'bubble':
      return bubbleOption(ds, cfg)
    default:
      return cartesianOption(ds, cfg)
  }
}

function emptyOption(message: string): EChartsOption {
  return { title: { text: message, left: 'center', top: 'middle', textStyle: { color: '#9aa3b2', fontWeight: 400 } } }
}

/** Line and bar charts share a category X axis + one series per Y column. */
function cartesianOption(ds: Dataset, cfg: ChartConfig): EChartsOption {
  const yCols = cfg.y.filter(Boolean)
  if (configError(cfg)) return emptyOption(configError(cfg)!)
  const labelPoints = aggregate(ds.rows, cfg.x, yCols[0], cfg.agg)
  const labels = labelPoints.map((p) => p.label)

  const series = yCols.map((yKey) => {
    const pts = aggregate(ds.rows, cfg.x, yKey, cfg.agg)
    const byLabel = new Map(pts.map((p) => [p.label, p]))
    const data = labels.map((l) => aggValue(byLabel.get(l)?.values ?? [], cfg.agg))
    if (cfg.type === 'bar') {
      return { name: yKey, type: 'bar' as const, data, emphasis: { focus: 'series' as const } }
    }
    return {
      name: yKey,
      type: 'line' as const,
      data,
      smooth: true,
      showSymbol: labels.length <= 40,
      ...(cfg.area ? { areaStyle: {} } : {}),
      emphasis: { focus: 'series' as const },
    }
  })

  return {
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: cfg.type === 'bar' ? 'shadow' : 'line' },
    },
    legend: { type: 'scroll', top: 0 },
    grid: { left: 64, right: 28, top: 44, bottom: 64 },
    toolbox: TOOLBOX,
    dataZoom: [
      { type: 'inside', xAxisIndex: 0 },
      { type: 'slider', xAxisIndex: 0, bottom: 12, height: 22 },
    ],
    xAxis: {
      type: 'category',
      data: labels,
      axisLabel: { rotate: labels.length > 12 ? 45 : 0, interval: 'auto' },
    },
    yAxis: { type: 'value', scale: true },
    series,
  }
}

function pieOption(ds: Dataset, cfg: ChartConfig): EChartsOption {
  const yKey = cfg.y[0]
  if (!yKey) return emptyOption('Choose a value column.')
  const pts = aggregate(ds.rows, cfg.x, yKey, cfg.agg)
  const data = pts
    .map((p) => ({ name: p.label, value: aggValue(p.values, cfg.agg) }))
    .sort((a, b) => b.value - a.value)
  return {
    tooltip: { trigger: 'item', formatter: '{b}: {c} ({d}%)' },
    legend: { type: 'scroll', orient: 'vertical', right: 0, top: 'middle' },
    toolbox: { feature: { saveAsImage: { title: 'Save as PNG' }, restore: { title: 'Reset chart' } } },
    series: [
      {
        type: 'pie',
        radius: ['35%', '65%'],
        center: ['38%', '55%'],
        data,
        label: { formatter: '{b}: {d}%' },
        emphasis: { itemStyle: { shadowBlur: 12, shadowColor: 'rgba(0,0,0,0.45)' } },
      },
    ],
  }
}

interface BubbleRow {
  x: number
  y: number
  s: number
  g: string
}

function bubbleOption(ds: Dataset, cfg: ChartConfig): EChartsOption {
  const yKey = cfg.y[0]
  if (!yKey) return emptyOption('Choose a value column.')
  if (cfg.x === yKey) return emptyOption('X and value must be different columns.')

  const rows: BubbleRow[] = ds.rows
    .map((r) => ({
      x: toNumber(r[cfg.x]),
      y: toNumber(r[yKey]),
      s: cfg.size ? toNumber(r[cfg.size]) : 1,
      g: cfg.group ? String(r[cfg.group] ?? '') : '',
    }))
    .filter((r): r is BubbleRow & { x: number; y: number } => r.x !== null && r.y !== null)
    .map((r) => ({ x: r.x, y: r.y, s: r.s ?? 1, g: r.g }))

  if (rows.length === 0)
    return emptyOption('No rows with numeric X and Y values — check the column choices.')

  const maxS = Math.max(1, ...rows.map((r) => r.s))
  const groups = [...new Set(rows.map((r) => r.g))]
  const series = (groups.length > 1 ? groups : ['']).map((g) => ({
    name: g || yKey,
    type: 'scatter' as const,
    data: rows.filter((r) => r.g === g).map((r) => [r.x, r.y, r.s]),
    symbolSize: (val: unknown) => {
      const v = Array.isArray(val) ? (val[2] as number) : 1
      return 6 + 34 * Math.sqrt(Math.max(0, v) / maxS)
    },
    emphasis: { focus: 'series' as const },
  }))

  return {
    tooltip: {
      trigger: 'item',
      formatter: (p: unknown) => {
        const v = (p as { value: number[]; seriesName: string }).value
        const name = (p as { seriesName: string }).seriesName
        return [
          cfg.group && name ? `${cfg.group}: ${name}` : null,
          `${cfg.x}: ${v[0]}`,
          `${yKey}: ${v[1]}`,
          cfg.size ? `${cfg.size}: ${v[2]}` : null,
        ]
          .filter(Boolean)
          .join('<br/>')
      },
    },
    legend: { type: 'scroll', top: 0 },
    grid: { left: 64, right: 28, top: 44, bottom: 64 },
    toolbox: TOOLBOX,
    dataZoom: [
      { type: 'inside', xAxisIndex: 0, yAxisIndex: 0 },
      { type: 'slider', xAxisIndex: 0, bottom: 12, height: 22 },
      { type: 'slider', yAxisIndex: 0, right: 8, width: 22, orient: 'vertical' },
    ],
    xAxis: { type: 'value', name: cfg.x, nameLocation: 'middle', nameGap: 32, scale: true },
    yAxis: { type: 'value', name: yKey, nameLocation: 'middle', nameGap: 48, scale: true },
    series,
  }
}
