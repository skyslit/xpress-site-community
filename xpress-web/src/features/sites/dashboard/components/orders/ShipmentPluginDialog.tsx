import { useEffect } from 'react'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'

type ShipmentPluginDialogProps = {
  open: boolean
  url: string
  title: string
  onOpenChange: (open: boolean) => void
}

export const ShipmentPluginDialog = ({ open, url, title, onOpenChange }: ShipmentPluginDialogProps) => {
  useEffect(() => {
    if (!open) return
    const onMessage = (event: MessageEvent) => {
      const data = event.data
      if (data && typeof data === 'object' && data.type === 'xpress-shipment') {
        onOpenChange(false)
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [open, onOpenChange])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="h-[85vh] max-w-3xl overflow-hidden p-0 sm:max-w-3xl">
        <DialogTitle className="sr-only">{title}</DialogTitle>
        {url ? <iframe title={title} src={url} className="h-full w-full border-0" /> : null}
      </DialogContent>
    </Dialog>
  )
}
