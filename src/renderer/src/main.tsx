import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { FxOverlay } from './components/FxOverlay'
import './styles.css'

const isOverlay = new URLSearchParams(window.location.search).get('overlay') === '1'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>{isOverlay ? <FxOverlay /> : <App />}</React.StrictMode>
)
