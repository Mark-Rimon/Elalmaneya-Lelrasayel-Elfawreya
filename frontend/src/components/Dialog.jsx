import { useEffect, useRef } from 'react'
import { IconClose } from './Icons.jsx'

// Wraps the native <dialog> element: it already traps focus and closes on Esc.
export default function Dialog({ title, onClose, children }) {
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current
    if (el && !el.open) el.showModal()
  }, [])
  return (
    <dialog ref={ref} className="dialog" onClose={onClose} onClick={(e) => e.target === ref.current && onClose()}>
      <div className="dialog-head">
        <h2>{title}</h2>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close"><IconClose /></button>
      </div>
      {children}
    </dialog>
  )
}
