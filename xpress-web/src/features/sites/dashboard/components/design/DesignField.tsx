import type { ReactNode } from 'react'
import { Label } from '@/components/ui/label'

type DesignFieldProps = {
  id: string
  label: string
  description?: string
  children: ReactNode
}

/** Labeled field block for design subpage forms. */
export const DesignField = ({ id, label, description, children }: DesignFieldProps) => (
  <div className="space-y-2 px-4 py-3.5">
    <div className="space-y-0.5">
      <Label htmlFor={id} className="text-sm font-medium text-foreground">
        {label}
      </Label>
      {description ? <p className="text-xs text-muted-foreground">{description}</p> : null}
    </div>
    {children}
  </div>
)
