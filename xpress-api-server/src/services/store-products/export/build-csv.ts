import { escapeCsvCell } from '../csv-utils'
import {
  canonicalToGridCells,
  IMPORT_GRID_COLUMNS,
  type CanonicalRow,
} from '../import/header-aliases'

function csvHeaderLine(): string {
  return IMPORT_GRID_COLUMNS.map((col) => escapeCsvCell(col.label)).join(',')
}

function csvDataLine(row: CanonicalRow): string {
  const cells = canonicalToGridCells(row)
  return IMPORT_GRID_COLUMNS.map((col) => escapeCsvCell(cells[col.key] ?? '')).join(',')
}

/** Incremental CSV builder with UTF-8 byte / row caps. */
export class ExportCsvBuilder {
  private readonly parts: string[] = []
  private bytes = 0
  private rowCount = 0

  constructor(
    private readonly maxBytes: number,
    private readonly maxRows: number,
  ) {
    this.appendLine(csvHeaderLine())
  }

  get dataRowCount() {
    return this.rowCount
  }

  /** @returns false when the next line would exceed caps */
  tryAppendRow(row: CanonicalRow): boolean {
    if (this.rowCount >= this.maxRows) return false
    const line = csvDataLine(row)
    const add = Buffer.byteLength(line, 'utf8') + 2 // joining \r\n
    // +2 reserves the trailing \r\n written by toBuffer()
    if (this.bytes + add + 2 > this.maxBytes) return false
    this.appendLine(line)
    this.rowCount += 1
    return true
  }

  toBuffer(): Buffer {
    return Buffer.from(`${this.parts.join('\r\n')}\r\n`, 'utf8')
  }

  private appendLine(line: string) {
    if (this.parts.length > 0) {
      this.bytes += 2
    }
    this.parts.push(line)
    this.bytes += Buffer.byteLength(line, 'utf8')
  }
}
