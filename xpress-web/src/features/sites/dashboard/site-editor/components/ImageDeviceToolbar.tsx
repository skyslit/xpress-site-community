import { MonitorIcon, SmartphoneIcon, TabletIcon, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useSiteEditor } from '../context/SiteEditorContext'
import type { ImageDeviceMode } from '../lib/image-device'

const DEVICE_OPTIONS: {
  mode: ImageDeviceMode
  label: string
  icon: LucideIcon
}[] = [
  { mode: 'desktop', label: 'Laptop', icon: MonitorIcon },
  { mode: 'tab', label: 'Tablet', icon: TabletIcon },
  { mode: 'mobile', label: 'Mobile', icon: SmartphoneIcon },
]

export function ImageDeviceToolbar({ className }: { className?: string }) {
  const { imageDeviceMode, setImageDeviceMode } = useSiteEditor()

  return (
    <div
      role="group"
      aria-label="Image device"
      className={cn(
        'flex items-center justify-center gap-5 border-b border-[#F7F7F7] bg-white px-4 py-3',
        className,
      )}
    >
      {DEVICE_OPTIONS.map(({ mode, label, icon: Icon }) => {
        const selected = imageDeviceMode === mode
        return (
          <button
            key={mode}
            type="button"
            aria-pressed={selected}
            aria-label={`${label} images`}
            onClick={() => setImageDeviceMode(mode)}
            className={cn(
              'inline-flex items-center justify-center gap-1.5 rounded-[18px] px-4.5 py-2 text-[13px] text-foreground transition-colors',
              selected ? 'bg-[#F4F4F4] font-medium' : 'bg-transparent font-normal',
            )}
          >
            <Icon className="size-4 shrink-0" aria-hidden="true" />
            {label}
          </button>
        )
      })}
    </div>
  )
}
