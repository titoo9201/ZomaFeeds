import { createContext, useContext } from 'react'

// The route Guard already loads `/api/auth/me` before rendering a role's pages; it shares that
// session ({ role, account }) here so navigation bars can show the name/avatar without refetching.
export const SessionContext = createContext(null)

export const useSession = () => useContext(SessionContext)
