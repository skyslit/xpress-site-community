export const EDITOR_BLOCK_ID_ATTR = 'data-editor-block-id'

type BlockLayout = { y: number; height: number }

function pickVisibleBlockId(
  blockIds: string[],
  layouts: Record<string, BlockLayout>,
  contentOffsetY: number,
  viewportHeight: number,
): string | null {
  if (contentOffsetY <= 8) return ''
  if (blockIds.length === 0 || viewportHeight <= 0) return null

  const targetY = contentOffsetY + viewportHeight * 0.25
  let nearestId: string | null = null
  let nearestDist = Infinity

  for (const blockId of blockIds) {
    const layout = layouts[blockId]
    if (!layout) continue

    const top = layout.y
    const bottom = layout.y + layout.height
    if (targetY >= top && targetY < bottom) {
      return blockId
    }

    const center = top + layout.height / 2
    const dist = Math.abs(center - targetY)
    if (dist < nearestDist) {
      nearestDist = dist
      nearestId = blockId
    }
  }

  return nearestId
}

function measureBlockLayouts(
  scrollEl: HTMLElement,
  blockIds: string[],
): Record<string, BlockLayout> {
  const containerRect = scrollEl.getBoundingClientRect()
  const scrollTop = scrollEl.scrollTop
  const layouts: Record<string, BlockLayout> = {}

  for (const blockId of blockIds) {
    const node = scrollEl.querySelector(
      `[${EDITOR_BLOCK_ID_ATTR}="${CSS.escape(blockId)}"]`,
    )
    if (!(node instanceof HTMLElement)) continue
    const rect = node.getBoundingClientRect()
    layouts[blockId] = {
      y: rect.top - containerRect.top + scrollTop,
      height: rect.height,
    }
  }

  return layouts
}

export function pickVisibleBlockIdFromCanvas(
  scrollEl: HTMLElement,
  blockIds: string[],
): string | null {
  return pickVisibleBlockId(
    blockIds,
    measureBlockLayouts(scrollEl, blockIds),
    scrollEl.scrollTop,
    scrollEl.clientHeight,
  )
}
