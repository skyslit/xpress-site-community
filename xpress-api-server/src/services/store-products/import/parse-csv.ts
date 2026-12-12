type CsvParseResult = {
  headers: string[]
  rows: string[][]
}

/** Minimal RFC4180-ish CSV parser (quoted fields, commas, CRLF). */
export function parseCsv(text: string): CsvParseResult {
  const normalized = text.replace(/^\uFEFF/, '')
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false
  let i = 0

  const pushField = () => {
    row.push(field)
    field = ''
  }

  const pushRow = () => {
    // Skip completely empty trailing lines
    if (row.length === 1 && row[0] === '' && rows.length > 0) {
      row = []
      return
    }
    rows.push(row)
    row = []
  }

  while (i < normalized.length) {
    const ch = normalized[i]!

    if (inQuotes) {
      if (ch === '"') {
        if (normalized[i + 1] === '"') {
          field += '"'
          i += 2
          continue
        }
        inQuotes = false
        i += 1
        continue
      }
      field += ch
      i += 1
      continue
    }

    if (ch === '"') {
      inQuotes = true
      i += 1
      continue
    }

    if (ch === ',') {
      pushField()
      i += 1
      continue
    }

    if (ch === '\r') {
      pushField()
      pushRow()
      i += normalized[i + 1] === '\n' ? 2 : 1
      continue
    }

    if (ch === '\n') {
      pushField()
      pushRow()
      i += 1
      continue
    }

    field += ch
    i += 1
  }

  // Last field/row (file without trailing newline)
  if (field.length > 0 || row.length > 0 || inQuotes) {
    pushField()
    pushRow()
  }

  if (rows.length === 0) {
    return { headers: [], rows: [] }
  }

  const headers = rows[0]!.map((h) => h.trim())
  const dataRows = rows.slice(1).filter((r) => r.some((cell) => cell.trim() !== ''))

  // Pad/truncate rows to header width
  const width = headers.length
  const normalizedRows = dataRows.map((r) => {
    const next = r.slice(0, width)
    while (next.length < width) next.push('')
    return next
  })

  return { headers, rows: normalizedRows }
}

export function rowsToObjects(
  headers: string[],
  rows: string[][],
): Array<Record<string, string>> {
  return rows.map((row) => {
    const obj: Record<string, string> = {}
    for (let i = 0; i < headers.length; i++) {
      const key = headers[i]!
      if (!key) continue
      obj[key] = (row[i] ?? '').trim()
    }
    return obj
  })
}
