import React from 'react'

import './styles/theme.css'
import AppRoutes from './routes/AppRoutes'
import './components/ThemeToggle'
import SiteNotice from './components/SiteNotice'

function App() {


  return (
    <>
      <AppRoutes />
      <SiteNotice />
    </>
  )
}

export default App
