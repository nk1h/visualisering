# CSV Visualisering

A local webapp for turning `.csv` files into interactive diagrams — no backend, everything runs in the browser.

## Run it

```bash
npm install
npm run dev      # then open http://localhost:5173
```

## Use it

1. Drop one or more `.csv` files into the sidebar (or click to browse), or press **Load sample data** to try the bundled examples in `src/samples/`.
2. Pick a dataset tab, then choose a diagram type: **line/area, bar, pie/donut, or bubble**.
3. Map columns: X axis, value column(s), and for bubble charts a size column and an optional "color by" column.
4. Duplicate X values are combined with sum / average / count / first.

Charts are interactive: hover for tooltips, drag to zoom (slider at the bottom), click legend entries to hide series, and use the icons at the top right of the chart to save a PNG or reset.

## Stack

- Vite + React + TypeScript
- [Apache ECharts](https://echarts.apache.org/) for rendering
- [PapaParse](https://www.papaparse.com/) for CSV parsing

Column types (number / date / category) are auto-detected per file.

## Build for static hosting

```bash
npm run build    # output in dist/ — deploy that folder anywhere (GitHub Pages, Netlify, ...)
```

## Run fully offline — no server at all

`npm run build` produces a **single self-contained `dist/index.html`** (~1.4 MB) with all
JS, CSS, the favicon, and the sample CSVs inlined. Copy just that one file to any computer
and double-click it — it runs from `file://` in Chrome/Edge/Firefox with no internet and no
installed software. This works because:

- `vite-plugin-singlefile` inlines everything into the HTML — browsers block external
  `<script type="module">` files on `file://` (CORS), but inline module scripts are fine.
- `base: './'` in `vite.config.ts` keeps any remaining paths relative.
- The sample CSVs are bundled via `?raw` imports instead of `fetch()`, since `fetch()` of
  local files is blocked on `file://`.

Verified by loading `dist/index.html` via `file://` in headless Chrome: the app boots,
loads both samples, and renders the chart with zero console errors.
