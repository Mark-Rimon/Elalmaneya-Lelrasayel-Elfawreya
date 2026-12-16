import { HashRouter as Router, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider } from './state/AuthContext.jsx'
import Layout from './Pages/Layout.jsx'
import Login from './Pages/Login.jsx'
import Home from './Pages/Home.jsx'
import Settings from './Pages/Settings.jsx'
import Stats from './Pages/Stats.jsx'
import NetworkStats from './Pages/NetworkStats.jsx'
import Teapot from './Pages/Teapot.jsx'

// HashRouter keeps URLs like  http://192.168.1.5:5173/#/c/3  so no server-side routing is needed.
export default function App() {
  return (
    <AuthProvider>
      <Router>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/418" element={<Teapot />} />
          <Route element={<Layout />}>
            <Route path="/" element={<Home />} />
            <Route path="/c/:id" element={<Home />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/stats" element={<Stats />} />
            <Route path="/network-stats" element={<NetworkStats />} />
          </Route>
          <Route path="*" element={<Navigate to="/418" replace />} />
        </Routes>
      </Router>
    </AuthProvider>
  )
}