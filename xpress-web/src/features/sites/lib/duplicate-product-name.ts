/** Matches the merchant copy convention: "Widget copy", then "Widget copy_1". */
export const nextDuplicateProductName = (productName: string) => {
  const baseName = (productName || 'Product').trim()
  const copyMatch = baseName.match(/^(.*)\s+copy(?:_(\d+))?$/i)

  if (copyMatch) {
    const nameWithoutCopy = copyMatch[1].trim()
    const currentCount = copyMatch[2] ? parseInt(copyMatch[2], 10) : 0
    return `${nameWithoutCopy} copy_${currentCount + 1}`
  }

  return `${baseName} copy`
}
