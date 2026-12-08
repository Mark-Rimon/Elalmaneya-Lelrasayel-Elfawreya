import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './Home.css'
import './login.css'
import './setting.css'
import App from './App.jsx'
import './socket.ts'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

