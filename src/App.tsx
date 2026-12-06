import { useCallback, useMemo, useState } from 'react'
import './App.css'
import { ChartView } from './components/ChartView'
import { ConfigPanel } from './components/ConfigPanel'
import { DataPreview } from './components/DataPreview'
import { DropZone } from './components/DropZone'
import { buildOption, configError, defaultConfig } from './lib/charts'
import type { ChartConfig } from './lib/charts'
import { parseCsvFile } from './lib/csv'
import type { Dataset } from './lib/types'
import salesCsv from './samples/sales.csv?raw'
import websiteTrafficCsv from './samples/website_traffic.csv?raw'

// Samples are bundled as raw strings: fetch() of local files is blocked
// when the app runs from file://, so nothing may be loaded over the network.
const SAMPLES: Record<string, string> = {
  'sales.csv': salesCsv,
  'website_traffic.csv': websiteTrafficCsv,
}

export default function App() {
  const [datasets, setDatasets] = useState<Dataset[]>([])
  const [configs, setConfigs] = useState<Record<string, ChartConfig>>({})
  const [activeId, setActiveId] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const addFiles = useCallback(async (files: File[]) => {
    const csvs = files.filter((f) => /\.csv$/i.test(f.name) || f.type === 'text/csv')
    if (csvs.length === 0) return
    setLoading(true)
    setError(null)
    try {
      for (const file of csvs) {
        const ds = await parseCsvFile(file)
        setDatasets((prev) => [...prev, ds])
        setConfigs((prev) => ({ ...prev, [ds.id]: defaultConfig(ds) }))
        setActiveId((prev) => prev ?? ds.id)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }, [])

  const loadSamples = useCallback(async () => {
    try {
      const files = Object.entries(SAMPLES).map(
        ([name, text]) => new File([text], name, { type: 'text/csv' }),
      )
      await addFiles(files)
    } catch {
      setError('Could not load the sample files.')
    }
  }, [addFiles])

  const removeDataset = useCallback((id: string) => {
    setDatasets((prev) => prev.filter((d) => d.id !== id))
    setConfigs((prev) => {
      const next = { ...prev }
      delete next[id]
      return next
    })
    setActiveId((prev) => {
      if (prev !== id) return prev
      const remaining = datasets.filter((d) => d.id !== id)
      return remaining[0]?.id ?? null
    })
  }, [datasets])

  const active = datasets.find((d) => d.id === activeId) ?? null
  const activeConfig = active ? configs[active.id] : undefined

  const option = useMemo(
    () => (active && activeConfig ? buildOption(active, activeConfig) : null),
    [active, activeConfig],
  )
  const activeError = activeConfig ? configError(activeConfig) : null

  const patchConfig = (patch: Partial<ChartConfig>) => {
    if (!activeId) return
    setConfigs((prev) => ({
      ...prev,
      [activeId]: { ...prev[activeId], ...patch },
    }))
  }

  return (
    <div className="app">
      <header className="topbar">
        <h1>CSV Visualisering</h1>
        <button type="button" className="ghost-btn" onClick={loadSamples}>
          Load sample data
        </button>
      </header>

      <div className="layout">
        <aside className="sidebar">
          <DropZone onFiles={addFiles} loading={loading} />
          {error && <div className="error">{error}</div>}

          {datasets.length > 0 && (
            <div className="tabs">
              {datasets.map((d) => (
                <div
                  key={d.id}
                  className={`tab${d.id === activeId ? ' active' : ''}`}
                  onClick={() => setActiveId(d.id)}
                >
                  <span className="tab-name">{d.name}</span>
                  <button
                    type="button"
                    className="tab-close"
                    title={`Remove ${d.name}`}
                    onClick={(e) => {
                      e.stopPropagation()
                      removeDataset(d.id)
                    }}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}

          {active && activeConfig && (
            <ConfigPanel dataset={active} config={activeConfig} onChange={patchConfig} />
          )}
          {active && <DataPreview dataset={active} />}
        </aside>

        <main className="main">
          {active && activeConfig && option ? (
            activeError ? (
              <div className="placeholder">{activeError}</div>
            ) : (
              <ChartView option={option} title={active.name} />
            )
          ) : (
            <div className="placeholder big">
              <p className="placeholder-title">No data yet</p>
              <p>
                Drop one or more <code>.csv</code> files in the sidebar, or load the
                samples to see what this can do.
              </p>
              <button type="button" className="primary-btn" onClick={loadSamples}>
                Load sample data
              </button>
            </div>
          )}
        </main>
      </div>
    </div>
  )
}
