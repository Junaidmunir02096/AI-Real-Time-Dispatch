import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { Button } from './Button'

interface ModalProps { children: ReactNode; isOpen: boolean; onClose: () => void; title: string }

export function Modal({ children, isOpen, onClose, title }: ModalProps) {
  const dialogRef = useRef<HTMLElement>(null)
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  useEffect(() => { if (!isOpen) return; const previouslyFocusedElement = document.activeElement as HTMLElement | null; const focusModal = () => closeButtonRef.current?.focus(); const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); if (event.key !== 'Tab' || !dialogRef.current) return; const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')); if (!focusable.length) return; const first = focusable[0]; const last = focusable[focusable.length - 1]; if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() } else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() } }; const frame = window.requestAnimationFrame(focusModal); window.addEventListener('keydown', closeOnEscape); return () => { window.cancelAnimationFrame(frame); window.removeEventListener('keydown', closeOnEscape); previouslyFocusedElement?.focus() } }, [isOpen, onClose])
  if (!isOpen) return null
  return <div className="fixed inset-0 z-50 grid place-items-center bg-text-primary/35 p-4" role="presentation" onMouseDown={onClose}><section ref={dialogRef} className="max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-card bg-white p-5 shadow-modal sm:p-6" role="dialog" aria-modal="true" aria-labelledby="modal-title" onMouseDown={(event) => event.stopPropagation()}><header className="flex items-start justify-between gap-4"><h2 id="modal-title" className="text-lg font-bold text-text-primary">{title}</h2><Button ref={closeButtonRef} variant="ghost" size="sm" className="-mr-2 -mt-2 size-9 !px-0" aria-label="Close modal" onClick={onClose}><X size={17} /></Button></header><div className="mt-4 text-sm text-text-secondary">{children}</div></section></div>
}
