import { deepEqual } from '@/lib/deep-equal'

type BlockLike = {
  id: string
}

export function findChangedBlockId<T extends BlockLike>(
  prev: T[],
  next: T[],
): string | null {
  if (next.length < prev.length) return null

  const prevIds = new Set(prev.map((block) => block.id))
  const added = next.find((block) => !prevIds.has(block.id))
  if (added) return added.id

  const len = Math.min(prev.length, next.length)
  for (let i = 0; i < len; i++) {
    if (prev[i].id !== next[i].id) return next[i].id
    if (!deepEqual(prev[i], next[i])) return next[i].id
  }

  return next.length > prev.length ? (next[next.length - 1]?.id ?? null) : null
}
