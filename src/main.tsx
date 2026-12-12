import { createRoot } from 'react-dom/client'
import '@fontsource/jersey-10/latin-400.css'
import '@fontsource/chakra-petch/latin-500.css'
import '@fontsource/chakra-petch/latin-700.css'
import './style.css'
import { App } from './App.tsx'

createRoot(document.getElementById('root')!).render(<App />)
