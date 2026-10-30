export interface CsvRow {
  line: number
  values: Record<string, string>
}

export function parseCsv(input: string): { headers: string[]; rows: CsvRow[] } {
  const records: string[][] = []
  let record: string[] = []
  let value = ''
  let quoted = false
  for (let index = 0; index < input.length; index += 1) {
    const character = input[index]
    const next = input[index + 1]
    if (quoted) {
      if (character === '"' && next === '"') { value += '"'; index += 1 }
      else if (character === '"') quoted = false
      else value += character
    } else if (character === '"') quoted = true
    else if (character === ',') { record.push(value); value = '' }
    else if (character === '\n') { record.push(value); records.push(record); record = []; value = '' }
    else if (character !== '\r') value += character
  }
  if (quoted) throw new Error('CSV contains an unterminated quoted field.')
  if (value.length > 0 || record.length > 0) { record.push(value); records.push(record) }
  const [headerRecord, ...dataRecords] = records.filter((row) => row.some((cell) => cell.trim().length > 0))
  if (!headerRecord) throw new Error('CSV must contain a header row.')
  const headers = headerRecord.map((header) => header.trim().toLowerCase())
  if (new Set(headers).size !== headers.length || headers.some((header) => header.length === 0)) throw new Error('CSV headers must be unique and non-empty.')
  return {
    headers,
    rows: dataRecords.map((values, index) => ({ line: index + 2, values: Object.fromEntries(headers.map((header, column) => [header, (values[column] ?? '').trim()])) })),
  }
}

export function csvEscape(value: string | number | null) {
  const text = value === null ? '' : String(value)
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text
  return `"${safe.replaceAll('"', '""')}"`
}

export function toCsv(headers: readonly string[], rows: readonly (readonly (string | number | null)[])[]) {
  return [headers.map(csvEscape).join(','), ...rows.map((row) => row.map(csvEscape).join(','))].join('\r\n') + '\r\n'
}
