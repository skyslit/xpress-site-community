/** Aspect ratio for cropType. Unknown types default to square. */
export const getCropAspect = (cropType: string): number => {
  switch (cropType.toLowerCase()) {
    case 'logo':
      return 3.6
    case 'grid':
      return 3 / 2
    case 'section':
    case 'banner':
      return 2
    case 'gallery':
      return 4 / 3
    case 'monitor':
      return 16 / 7
    case 'team':
      return 2 / 3
    case 'favicon':
    case 'product':
    case 'logos':
    default:
      return 1
  }
}
