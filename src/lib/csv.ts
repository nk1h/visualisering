import Papa from 'papaparse'
import type { ColumnInfo, ColumnType, Dataset } from './types'

let counter = 0

/** Parse a CSV File into a Dataset, detecting a type for every column. */
export function parseCsvFile(file: File): Promise<Dataset> {
  return new Promise((resolve, reject) => {
    Papa.parse<Record<string, unknown>>(file, {
      header: true,
      dynamicTyping: false,
      skipEmptyLines: 'greedy',
      complete: (results) => {
        const rows = results.data.filter(
          (r) => r && Object.values(r).some((v) => v !== '' && v != null),
        )
        const names =
          results.meta.fields && results.meta.fields.length > 0
            ? results.meta.fields
            : rows.length > 0
              ? Object.keys(rows[0])
              : []
        const columns: ColumnInfo[] = names.map((name) => ({
          name,
          type: detectColumnType(rows, name),
        }))
        resolve({
          id: `ds-${Date.now()}-${++counter}`,
          name: file.name.replace(/\.csv$/i, ''),
          columns,
          rows,
        })
      },
      error: (err) => reject(err),
    })
  })
}

/** Classify a column by sampling up to 500 of its values. */
function detectColumnType(
  rows: Record<string, unknown>[],
  name: string,
): ColumnType {
  let total = 0
  let numeric = 0
  let dateLike = 0
  for (const row of rows.slice(0, 500)) {
    const v = row[name]
    if (v == null || String(v).trim() === '') continue
    total++
    const s = String(v).trim()
    if (Number.isFinite(Number(s))) {
      numeric++
    } else if (looksLikeDate(s)) {
      dateLike++
    }
  }
  if (total > 0 && numeric === total) return 'number'
  if (total > 0 && dateLike === total) return 'date'
  return 'category'
}

/**
 * Date.parse is very lenient (e.g. "2024" parses), so require the string to
 * actually look date-shaped: contains a separator between digits, or a month
 * name, before trusting Date.parse.
 */
function looksLikeDate(s: string): boolean {
  const hasDigitSeparator = /\d[-/.]\d/.test(s)
  const hasMonthName = /[A-Za-z]{3,}/.test(s)
  if (!hasDigitSeparator && !hasMonthName) return false
  if (/^\d+$/.test(s)) return false
  return !Number.isNaN(Date.parse(s))
}
