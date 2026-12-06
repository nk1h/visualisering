import type { Dataset } from '../lib/types'

const PREVIEW_ROWS = 8

export function DataPreview({ dataset }: { dataset: Dataset }) {
  return (
    <section className="panel">
      <h2>
        Data <span className="muted">— {dataset.rows.length} rows</span>
      </h2>
      <div className="chips">
        {dataset.columns.map((c) => (
          <span key={c.name} className={`chip chip-${c.type}`} title={c.type}>
            {c.name}
          </span>
        ))}
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              {dataset.columns.map((c) => (
                <th key={c.name}>{c.name}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {dataset.rows.slice(0, PREVIEW_ROWS).map((row, i) => (
              <tr key={i}>
                {dataset.columns.map((c) => (
                  <td key={c.name}>{String(row[c.name] ?? '')}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
