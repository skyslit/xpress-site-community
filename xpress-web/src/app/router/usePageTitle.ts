import { useEffect } from 'react'

const APP_NAME = 'Xpress Site'

/** Sets document.title and an optional meta description. Restores the title and removes the description on cleanup. */
export const usePageTitle = (title: string, description?: string) => {
  useEffect(() => {
    const previousTitle = document.title
    document.title = title.includes(APP_NAME) ? title : `${title} - ${APP_NAME}`

    let meta: HTMLMetaElement | null = null
    if (description) {
      meta = document.createElement('meta')
      meta.name = 'description'
      meta.content = description
      document.head.appendChild(meta)
    }

    return () => {
      document.title = previousTitle
      meta?.remove()
    }
  }, [title, description])
}
