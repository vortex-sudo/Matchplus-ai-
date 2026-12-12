import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { App } from './App'
import { AppProvider } from './state/AppState'
import { ConsentProvider } from './state/Consent'
import './index.css'

/** Remounts everything after "Delete my data" so no in-memory copy of the deleted data survives. */
function Root() {
  const [generation, setGeneration] = useState(0)
  useEffect(() => {
    const onReset = () => setGeneration((g) => g + 1)
    window.addEventListener('mp:data-deleted', onReset)
    return () => window.removeEventListener('mp:data-deleted', onReset)
  }, [])
  return (
    <ConsentProvider key={generation}>
      <AppProvider>
        <App />
      </AppProvider>
    </ConsentProvider>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Root />
    </BrowserRouter>
  </StrictMode>,
)
