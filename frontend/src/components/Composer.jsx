import { useRef, useState } from 'react'
import { IconSend } from './Icons.jsx'

const MAX = 2000

/** Message box. Enter sends, Shift+Enter makes a new line. */
export default function Composer({ onSend }) {
  const [text, setText] = useState('')
  const ref = useRef(null)

  function submit(e) {
    e?.preventDefault()
    if (!text.trim()) return
    onSend(text)
    setText('')
    if (ref.current) ref.current.style.height = 'auto'
    ref.current?.focus()
  }

  function grow(el) {
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`
  }

  return (
    <form className="composer" onSubmit={submit}>
      <textarea
        ref={ref}
        rows={1}
        value={text}
        maxLength={MAX}
        placeholder="Write a message"
        aria-label="Message"
        onChange={(e) => { setText(e.target.value); grow(e.target) }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) submit(e)
        }}
      />
      <button className="send" disabled={!text.trim()} aria-label="Send message"><IconSend /></button>
    </form>
  )
}
