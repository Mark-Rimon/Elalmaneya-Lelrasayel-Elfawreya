import { useEffect, useRef } from 'react'
import video from '../assets/418.mp4'

export default function Teapot() {
  const ref = useRef(null)

  useEffect(() => {
    const v = ref.current
    if (!v) return

    v.muted = false
    v.play().catch(() => {
      // Autoplay with sound was blocked: play muted, unmute on first interaction
      v.muted = true
      v.play().catch(() => {})
      const unmute = () => {
        v.muted = false
        v.play().catch(() => {})
        window.removeEventListener('pointerdown', unmute)
        window.removeEventListener('keydown', unmute)
      }
      window.addEventListener('pointerdown', unmute)
      window.addEventListener('keydown', unmute)
    })
  }, [])

  return (
    <div style={{
      position: 'fixed', inset: 0, background: '#000',
      display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center', gap: '1.5rem',
      padding: '1rem', boxSizing: 'border-box',
    }}>
      <h1 style={{
        color: '#fff', margin: 0, textAlign: 'center',
        fontSize: 'clamp(1.25rem, 4vw, 2.5rem)',
      }}>
        418: Redirected from 404: does not exist
      </h1>
      <video
        ref={ref}
        src={video}
        autoPlay
        loop
        playsInline
        style={{ maxWidth: '100%', minHeight: 0, flex: '0 1 auto', maxHeight: '80vh' }}
      />
    </div>
  )
}