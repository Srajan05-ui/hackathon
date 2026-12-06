import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { AlertCircle, X } from 'lucide-react'

type Tone = 'primary' | 'secondary' | 'light'

export function Action({ to, children, tone = 'primary' }: { to: string; children: ReactNode; tone?: Tone }) {
  return <Link className={`button ${tone}`} to={to}>{children}</Link>
}

export function Button({ children, tone = 'primary', className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: Tone }) {
  return <button className={`button ${tone} ${className}`} {...props}>{children}</button>
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`card ${className}`}>{children}</section>
}

export function Page({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return <div className="wrap inner"><div className="page-heading"><h1>{title}</h1><p>{description}</p></div>{children}</div>
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="field"><span>{label}</span>{children}</label>
}

export function ErrorMessage({ children }: { children: ReactNode }) {
  return <div className="error" role="alert"><AlertCircle size={18} />{children}</div>
}

export function Loading() {
  return <div className="loading" role="status"><span />Loading…</div>
}

export function Modal({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])
  return <dialog ref={dialog} className="dialog" aria-labelledby="dialog-title" onCancel={onClose}>
    <div className="row between"><h2 id="dialog-title">{title}</h2><button className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={20} /></button></div>
    {children}
    <Button type="button" onClick={onClose}>Done</Button>
  </dialog>
}
