/**
 * RFC4180-ish cell escaping shared by import template and product export.
 * Also prefixes spreadsheet formula triggers so Excel/LibreOffice won't execute them.
 */
export function escapeCsvCell(value: string): string {
  let cell = value
  // OWASP CSV injection: neutralize leading = + - @ and tab/CR
  if (/^[=+\-@\t\r]/.test(cell)) {
    cell = `'${cell}`
  }
  if (/[",\n\r]/.test(cell)) {
    return `"${cell.replace(/"/g, '""')}"`
  }
  return cell
}
