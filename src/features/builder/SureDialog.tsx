import type { ReactNode } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'

interface SureDialogProps {
  open: boolean
  onClose: () => void
  title: string
  detail: string
  /** The buttons. */
  children: ReactNode
}

/** Asks before something is lost. */
export const SureDialog = ({ open, onClose, title, detail, children }: SureDialogProps) => (
  <Dialog
    open={open}
    onOpenChange={(now) => {
      if (!now) onClose()
    }}
  >
    <DialogContent>
      <DialogTitle>{title}</DialogTitle>
      <DialogDescription>{detail}</DialogDescription>
      <div className="flex flex-wrap gap-2">{children}</div>
    </DialogContent>
  </Dialog>
)
