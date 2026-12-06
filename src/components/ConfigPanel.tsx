import { adjustForType } from '../lib/charts'
import type { Agg, ChartConfig, ChartType } from '../lib/charts'
import type { Dataset } from '../lib/types'

const TYPES: { id: ChartType; label: string }[] = [
  { id: 'line', label: 'Line / area' },
  { id: 'bar', label: 'Bar' },
  { id: 'pie', label: 'Pie / donut' },
  { id: 'bubble', label: 'Bubble' },
]

const AGGS: { id: Agg; label: string }[] = [
  { id: 'sum', label: 'Sum' },
  { id: 'avg', label: 'Average' },
  { id: 'count', label: 'Count of rows' },
  { id: 'first', label: 'First value (no aggregation)' },
]

interface Props {
  dataset: Dataset
  config: ChartConfig
  onChange: (patch: Partial<ChartConfig>) => void
}

export function ConfigPanel({ dataset, config, onChange }: Props) {
  const allCols = dataset.columns.map((c) => c.name)
  const numericCols = dataset.columns.filter((c) => c.type === 'number').map((c) => c.name)
  const isCartesian = config.type === 'line' || config.type === 'bar'

  const toggleY = (col: string) => {
    if (isCartesian) {
      const y = config.y.includes(col)
        ? config.y.filter((c) => c !== col)
        : [...config.y, col]
      onChange({ y })
    } else {
      onChange({ y: [col] })
    }
  }

  return (
    <section className="panel">
      <h2>Diagram</h2>
      <div className="type-picker" role="radiogroup" aria-label="Diagram type">
        {TYPES.map((t) => (
          <button
            key={t.id}
            type="button"
            role="radio"
            aria-checked={config.type === t.id}
            className={`type-btn${config.type === t.id ? ' active' : ''}`}
            onClick={() => onChange(adjustForType(dataset, config, t.id))}
          >
            {t.label}
          </button>
        ))}
      </div>

      <label className="field">
        <span>{config.type === 'pie' ? 'Category' : 'X axis'}</span>
        <select value={config.x} onChange={(e) => onChange({ x: e.target.value })}>
          {allCols.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </label>

      <div className="field">
        <span>{isCartesian ? 'Value columns (multiple allowed)' : 'Value column'}</span>
        {isCartesian ? (
          <div className="checkbox-list">
            {numericCols.map((c) => (
              <label key={c} className="checkbox">
                <input
                  type="checkbox"
                  checked={config.y.includes(c)}
                  onChange={() => toggleY(c)}
                />
                {c}
              </label>
            ))}
            {numericCols.length === 0 && (
              <em className="muted">No numeric columns detected.</em>
            )}
          </div>
        ) : (
          <select
            value={config.y[0] ?? ''}
            onChange={(e) => onChange({ y: e.target.value ? [e.target.value] : [] })}
          >
            <option value="">— choose —</option>
            {numericCols.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        )}
      </div>

      {config.type === 'bubble' && (
        <>
          <label className="field">
            <span>Bubble size</span>
            <select
              value={config.size ?? ''}
              onChange={(e) => onChange({ size: e.target.value || null })}
            >
              <option value="">— fixed size —</option>
              {numericCols.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Color by (optional)</span>
            <select
              value={config.group ?? ''}
              onChange={(e) => onChange({ group: e.target.value || null })}
            >
              <option value="">— none —</option>
              {allCols.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
        </>
      )}

      {(isCartesian || config.type === 'pie') && (
        <label className="field">
          <span>Combine duplicate X values by</span>
          <select value={config.agg} onChange={(e) => onChange({ agg: e.target.value as Agg })}>
            {AGGS.map((a) => (
              <option key={a.id} value={a.id}>
                {a.label}
              </option>
            ))}
          </select>
        </label>
      )}

      {config.type === 'line' && (
        <label className="checkbox field-inline">
          <input
            type="checkbox"
            checked={config.area}
            onChange={(e) => onChange({ area: e.target.checked })}
          />
          Fill area under the line
        </label>
      )}
    </section>
  )
}
