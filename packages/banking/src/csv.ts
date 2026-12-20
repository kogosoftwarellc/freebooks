import { signed, validDate, type Mapping, type Preview } from '../../shared/src/banking.ts'
export class BankError extends Error {}
export function parseCSV(file: string) {
  const rows: string[][] = []
  let row: string[] = [],
    field = '',
    quoted = false,
    closed = false
  const input = file.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  for (let i = 0; i <= input.length; i++) {
    const c = input[i] ?? '\n'
    if (quoted) {
      if (c !== '"') field += c
      else if (input[i + 1] === '"') {
        field += '"'
        i++
      } else {
        quoted = false
        closed = true
      }
    } else if (c === ',' || c === '\n') {
      row.push(field)
      field = ''
      closed = false
      if (c === '\n') {
        if (row.length > 1 || row[0]) rows.push(row)
        row = []
      }
    } else if (closed || (c === '"' && field)) throw new BankError('Invalid CSV quoting.')
    else if (c === '"') quoted = true
    else field += c
  }
  if (quoted || rows.length < 2) throw new BankError('Provide a CSV header and complete data rows.')
  return rows
}
export function preview(file: string, m: Mapping, currency: string, exponent: number): Preview[] {
  const [headers, ...rows] = parseCSV(file)
  const columns = Object.values(m).filter((v) => v !== undefined)
  if (new Set(columns).size !== columns.length || columns.some((v) => v < 0 || v >= headers.length))
    throw new BankError('Choose distinct columns.')
  return rows.map((row, i) => {
    const get = (n?: number) => (n === undefined ? '' : row[n]?.trim() ?? '')
    const date = get(m.date),
      description = get(m.description),
      amount = signed(get(m.amount), exponent)
    const error =
      row.length !== headers.length
        ? 'Unexpected column count'
        : !validDate(date)
        ? 'Use YYYY-MM-DD'
        : !description
        ? 'Missing description'
        : m.currency !== undefined && get(m.currency) !== currency
        ? 'Currency mismatch'
        : amount === null
        ? 'Invalid amount or precision'
        : null
    return {
      date,
      description,
      amount: amount?.toString() ?? '',
      payee: get(m.payee) || null,
      external: get(m.external) || null,
      position: i + 1,
      status: 'confirmed',
      error,
    }
  })
}
