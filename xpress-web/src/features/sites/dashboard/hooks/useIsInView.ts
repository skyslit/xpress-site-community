import { useCallback, useEffect, useState, type RefCallback } from 'react'

/** Nearest ancestor that scrolls (e.g. AppShell `<main>`). */
function getScrollParent(el: Element): Element | null {
  let parent = el.parentElement
  while (parent) {
    const { overflowY } = getComputedStyle(parent)
    if (overflowY === 'auto' || overflowY === 'scroll') {
      return parent
    }
    parent = parent.parentElement
  }
  return null
}

/** Tracks whether a mounted element is intersecting its scroll container. */
export function useIsInView<T extends Element = HTMLElement>(
  initial = true,
): { ref: RefCallback<T>; inView: boolean } {
  const [node, setNode] = useState<T | null>(null)
  const [inView, setInView] = useState(initial)

  useEffect(() => {
    if (!node) return

    const observer = new IntersectionObserver(
      ([entry]) => {
        setInView(!!entry?.isIntersecting)
      },
      { root: getScrollParent(node), threshold: 0 },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [node])

  const ref = useCallback((el: T | null) => {
    setNode(el)
  }, [])

  return { ref, inView }
}
