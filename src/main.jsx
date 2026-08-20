import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import './index.css'
import App from './App.jsx'

// HashRouter (no BrowserRouter): GitHub Pages sirve estáticos, no sabe reescribir
// /as-is al index.html. Además mantiene vivos los links viejos tipo #/tiempo.
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <HashRouter>
      <App />
    </HashRouter>
  </StrictMode>,
)
