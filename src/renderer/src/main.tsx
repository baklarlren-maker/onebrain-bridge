import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { FxOverlay } from './components/FxOverlay'
import { ReturnPill } from './components/ReturnPill'
import './styles/tokens.css'
import './styles/themes.css'
import './styles/layout.css'
import './styles/components.css'
import './styles/fx.css'

const params = new URLSearchParams(window.location.search)
const isOverlay = params.get('overlay') === '1'
const isPill = params.get('pill') === '1'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {isOverlay ? <FxOverlay /> : isPill ? <ReturnPill /> : <App />}
  </React.StrictMode>
)
