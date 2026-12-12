import { MonitorIcon, SmartphoneIcon, TabletIcon, type LucideIcon } from 'lucide-react'

export type ImageDeviceUploadMode = 'desktop' | 'tab' | 'mobile'

const DEVICE_BANNER: Record<
  ImageDeviceUploadMode,
  { label: string; icon: LucideIcon }
> = {
  desktop: { label: 'Monitor', icon: MonitorIcon },
  tab: { label: 'Tablet', icon: TabletIcon },
  mobile: { label: 'Mobile', icon: SmartphoneIcon },
}

export function ImageDeviceUploadBanner({ mode }: { mode: ImageDeviceUploadMode }) {
  const { label, icon: Icon } = DEVICE_BANNER[mode]
  return (
    <div className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#EAF1FF] px-3.5 py-2 text-[13px] text-[#1A62EF]">
      <span className="italic">Update image for:</span>
      <Icon className="size-3.5 shrink-0" aria-hidden="true" />
      <span className="font-medium">{label}</span>
    </div>
  )
}
