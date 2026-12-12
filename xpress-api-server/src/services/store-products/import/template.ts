import { escapeCsvCell } from '../csv-utils'
import {
  canonicalToGridCells,
  IMPORT_GRID_COLUMNS,
  type CanonicalRow,
} from './header-aliases'

/** Sample rows keyed by grid field so headers cannot drift from the import spreadsheet. */
const IMPORT_TEMPLATE_EXAMPLES: CanonicalRow[] = [
  {
    handle: 'organic-maple-syrup',
    title: 'Organic Maple Syrup',
    description: 'Pure Grade A maple syrup',
    brand: 'Forest Farms',
    productCode: 'MAPLE-500',
    price: '499',
    compareAtPrice: '599',
    stock: '50',
    option1Name: 'Volume',
    option1Value: '500ml',
    option2Name: 'Grade',
    option2Value: 'Amber',
    hsn: '1702',
    weight: '0.5',
    variantGrams: '500',
    weightUnit: 'kg',
    gstRate: '5',
    category: 'Pantry',
    productType: 'Pantry',
    imageSrc: 'https://example.com/maple-500.jpg',
    imagePosition: '1',
  },
  {
    handle: 'organic-maple-syrup',
    title: 'Organic Maple Syrup',
    description: 'Pure Grade A maple syrup',
    brand: 'Forest Farms',
    productCode: 'MAPLE-1000',
    price: '899',
    compareAtPrice: '999',
    stock: '30',
    option1Name: 'Volume',
    option1Value: '1000ml',
    option2Name: 'Grade',
    option2Value: 'Dark',
    hsn: '1702',
    weight: '1',
    variantGrams: '1000',
    weightUnit: 'kg',
    gstRate: '5',
    category: 'Pantry',
    productType: 'Pantry',
    imageSrc: 'https://example.com/maple-1000.jpg',
    imagePosition: '2',
  },
  {
    handle: 'insulated-bottle',
    title: 'Insulated Bottle',
    description: 'Keeps drinks cold for 24h',
    brand: 'Trail Co',
    productCode: 'SSB500BLK',
    price: '1299',
    stock: '120',
    optionName: 'Size',
    optionValue: '500ml',
    hsn: '9617',
    weight: '0.4',
    variantGrams: '400',
    weightUnit: 'kg',
    gstRate: '18',
    imageSrc: 'https://example.com/bottle.jpg',
    imagePosition: '1',
  },
]

export function buildImportTemplateCsv(): string {
  const header = IMPORT_GRID_COLUMNS.map((col) => escapeCsvCell(col.label)).join(',')
  const lines = IMPORT_TEMPLATE_EXAMPLES.map((row) => {
    const cells = canonicalToGridCells(row)
    return IMPORT_GRID_COLUMNS.map((col) => escapeCsvCell(cells[col.key] ?? '')).join(',')
  })
  return `${[header, ...lines].join('\r\n')}\r\n`
}
