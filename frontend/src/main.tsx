import { initWallet } from './wallet'
import {App} from './App.tsx'
import { createRoot } from 'react-dom/client'

initWallet().then(() => {
    createRoot(document.getElementById('root')!).render(<App />)
})