export async function runWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>,
  onProgress?: (completed: number, total: number) => void,
): Promise<PromiseSettledResult<R>[]> {
  const total = items.length
  if (total === 0) return []

  const results: PromiseSettledResult<R>[] = new Array(total)
  let nextIndex = 0
  let completed = 0

  const runOne = async () => {
    while (true) {
      const index = nextIndex
      nextIndex += 1
      if (index >= total) return

      try {
        const value = await worker(items[index], index)
        results[index] = { status: 'fulfilled', value }
      } catch (reason) {
        results[index] = { status: 'rejected', reason }
      }

      completed += 1
      onProgress?.(completed, total)
    }
  }

  const poolSize = Math.min(Math.max(1, limit), total)
  await Promise.all(Array.from({ length: poolSize }, () => runOne()))
  return results
}
