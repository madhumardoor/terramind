import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import Landing from './landing/Landing.tsx'

// "/" shows the marketing site; "/#/app" opens the existing dashboard unchanged.
function Root() {
  const [hash, setHash] = useState(window.location.hash)
  useEffect(() => {
    const onHash = () => setHash(window.location.hash)
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  return hash.startsWith('#/app') ? <App /> : <Landing />
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
)
// Mark light mode for box styling: the theme button reads "Dark" while the page is light
setInterval(() => {
  const light = [...document.querySelectorAll('button')].some(b => b.textContent?.trim() === 'Dark')
  document.documentElement.dataset.boxes = light ? 'light' : 'dark'
}, 500)
