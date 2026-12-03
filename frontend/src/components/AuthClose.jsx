import { useNavigate } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import ThemeToggle from './ThemeToggle'

// Top bar of the auth form column (Stitch p_02): round back button (to the landing page) on the
// left, theme toggle on the right.
const AuthClose = () => {
  const navigate = useNavigate()
  return <header className="au-topbar">
    <button className="au-icon-btn" type="button" onClick={() => navigate('/', { replace: true })} aria-label="Back to home">
      <ArrowLeft size={20} strokeWidth={1.5} aria-hidden="true" />
    </button>
    <ThemeToggle />
  </header>
}

export default AuthClose
