import * as XLSX from 'xlsx'
import { serviceError } from '../schemas'
import { MAX_IMPORT_FILE_BYTES, MAX_IMPORT_ROWS } from './constants'

const SPREADSHEET_EXTENSIONS = ['.xls', '.xlsx'] as const
const TEXT_EXTENSIONS = ['.csv', '.txt'] as const

function getImportFileExtension(filename?: string): string {
  const name = (filename ?? '').toLowerCase().trim()
  const dot = name.lastIndexOf('.')
  if (dot < 0) return ''
  return name.slice(dot)
}

export function assertImportFileLimits(buffer: Buffer, filename?: string) {
  if (buffer.byteLength === 0) {
    throw serviceError('Import file is empty', 400)
  }
  if (buffer.byteLength > MAX_IMPORT_FILE_BYTES) {
    throw serviceError(
      `Import file is too large (max ${Math.floor(MAX_IMPORT_FILE_BYTES / (1024 * 1024))}MB)`,
      400,
    )
  }
  const ext = getImportFileExtension(filename)
  if (
    filename &&
    !TEXT_EXTENSIONS.includes(ext as (typeof TEXT_EXTENSIONS)[number]) &&
    !SPREADSHEET_EXTENSIONS.includes(ext as (typeof SPREADSHEET_EXTENSIONS)[number])
  ) {
    throw serviceError('Only .csv, .txt, .xls, and .xlsx files are supported', 400)
  }
}

function sheetToCsvText(workbook: XLSX.WorkBook): string {
  const sheetName = workbook.SheetNames[0]
  if (!sheetName) {
    throw serviceError('Spreadsheet has no sheets', 400)
  }
  const sheet = workbook.Sheets[sheetName]
  if (!sheet) {
    throw serviceError('Spreadsheet sheet could not be read', 400)
  }
  return XLSX.utils.sheet_to_csv(sheet, { blankrows: false })
}

/** Normalize upload bytes to CSV text for the shared import pipeline. */
export function importFileBufferToCsvText(buffer: Buffer, filename?: string): string {
  const ext = getImportFileExtension(filename)

  if (SPREADSHEET_EXTENSIONS.includes(ext as (typeof SPREADSHEET_EXTENSIONS)[number])) {
    try {
      // Cap sheet rows early to limit CPU/memory from dense xlsx payloads
      const workbook = XLSX.read(buffer, {
        type: 'buffer',
        cellDates: false,
        sheetRows: MAX_IMPORT_ROWS + 2, // header + max data rows + 1 overflow probe
      })
      const csv = sheetToCsvText(workbook).trim()
      if (!csv) {
        throw serviceError('Spreadsheet is empty', 400)
      }
      return csv
    } catch (error) {
      if (error && typeof error === 'object' && 'status' in error) throw error
      throw serviceError('Could not read spreadsheet file. Try exporting as CSV.', 400)
    }
  }

  // .csv / .txt / unknown → treat as UTF-8 text
  const text = buffer.toString('utf8').replace(/^\uFEFF/, '').trim()
  if (!text) {
    throw serviceError('Import file is empty', 400)
  }
  return text
}
