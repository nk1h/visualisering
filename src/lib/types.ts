export type ColumnType = 'number' | 'date' | 'category'

export interface ColumnInfo {
  name: string
  type: ColumnType
}

export interface Dataset {
  id: string
  /** Original file name, shown in the UI. */
  name: string
  columns: ColumnInfo[]
  rows: Record<string, unknown>[]
}
