import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { IntegrationFieldDef } from '@/features/sites/lib/site-integrations'

type IntegrationFieldRowProps = {
  field: IntegrationFieldDef
  value: string
  isConnected?: boolean
  onChange: (value: string) => void
}

export const IntegrationFieldRow = ({
  field,
  value,
  isConnected = false,
  onChange,
}: IntegrationFieldRowProps) => {
  const placeholder =
    isConnected && field.connectedPlaceholder
      ? field.connectedPlaceholder
      : field.placeholder

  return (
    <div className="space-y-2 px-4 py-4">
      <div className="space-y-1">
        <Label htmlFor={field.id} className="text-sm font-medium text-foreground">
          {field.label}
        </Label>
        <p className="text-xs leading-relaxed text-muted-foreground">{field.helper}</p>
      </div>
      <Input
        id={field.id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        inputMode={field.inputMode}
        autoCapitalize={field.autoCapitalize}
        autoCorrect="off"
        spellCheck={false}
        className="font-mono text-[13px]"
      />
    </div>
  )
}
