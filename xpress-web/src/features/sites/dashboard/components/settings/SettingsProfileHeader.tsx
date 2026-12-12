import { StoreIcon } from 'lucide-react'

type SettingsProfileHeaderProps = {
  siteName: string
  email?: string | null
}

export const SettingsProfileHeader = ({ siteName, email }: SettingsProfileHeaderProps) => (
  <header className="flex flex-col items-center gap-2 text-center">
    <div className="flex size-16 items-center justify-center rounded-full border border-border bg-white shadow-sm dark:bg-card">
      <StoreIcon className="size-7 text-foreground" aria-hidden="true" />
    </div>
    <div className="w-full min-w-0 max-w-full space-y-0.5 px-4">
      <h1 className="truncate font-bricolage text-xl font-semibold tracking-tight text-foreground">
        {siteName}
      </h1>
      {email && (
        <p className="truncate font-inter text-sm font-normal text-[#635C71]">{email}</p>
      )}
    </div>
  </header>
)
