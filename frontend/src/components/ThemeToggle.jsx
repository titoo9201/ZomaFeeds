import { useEffect, useState } from 'react'
import { Moon, Sun } from 'lucide-react'
import '../styles/theme-toggle.css'

const getInitialTheme = () => {
  const savedTheme = window.localStorage.getItem('zomafeeds-theme')
  return savedTheme === 'dark' || savedTheme === 'light' ? savedTheme : 'light'
}

const applyTheme = theme => {
  document.documentElement.dataset.theme = theme
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#000000' : '#FFFFFF')
}

// Apply the saved theme as early as possible so pages without a toggle still render correctly.
applyTheme(getInitialTheme())

// Icon-only 44px circle that lives inside headers / nav bars — never floats over content.
// Several toggles can be on screen (e.g. top bar + page header); they stay in sync via an event.
const THEME_EVENT = 'zomafeeds-theme-change'

const ThemeToggle = ({ className = '', variant = 'default' }) => {
  const [theme, setTheme] = useState(getInitialTheme)

  useEffect(() => {
    const sync = () => setTheme(getInitialTheme())
    window.addEventListener(THEME_EVENT, sync)
    return () => window.removeEventListener(THEME_EVENT, sync)
  }, [])

  const toggle = () => {
    const nextTheme = theme === 'light' ? 'dark' : 'light'
    window.localStorage.setItem('zomafeeds-theme', nextTheme)
    applyTheme(nextTheme)
    setTheme(nextTheme)
    window.dispatchEvent(new Event(THEME_EVENT))
  }

  const nextLabel = theme === 'light' ? 'dark' : 'light'
  return <button className={`theme-toggle theme-toggle--${variant} ${className}`.trim()} type="button" onClick={toggle} aria-label={`Switch to ${nextLabel} mode`} title={`Switch to ${nextLabel} mode`}>
    {theme === 'light' ? <Moon size={20} strokeWidth={1.5} aria-hidden="true" /> : <Sun size={20} strokeWidth={1.5} aria-hidden="true" />}
  </button>
}

export default ThemeToggle
