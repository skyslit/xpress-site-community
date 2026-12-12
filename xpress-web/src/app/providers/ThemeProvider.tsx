import { ThemeProvider as NextThemesProvider } from 'next-themes'
import type { ReactNode } from 'react'

const STORAGE_KEY = 'xpress-theme'

export const ThemeProvider = ({ children }: { children: ReactNode }) => (
  <NextThemesProvider
    attribute="class"
    defaultTheme="light"
    enableSystem
    storageKey={STORAGE_KEY}
    disableTransitionOnChange
  >
    {children}
  </NextThemesProvider>
)
