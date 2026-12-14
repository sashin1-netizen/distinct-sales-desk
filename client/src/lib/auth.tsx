import { createContext, useContext, useState, useEffect } from 'react'

type User = { id: number; username: string; must_change_password?: boolean } | null
const Ctx = createContext<{ user: User; login: (u: string, p: string) => Promise<void>; logout: () => void }>({ user: null, login: async () => {}, logout: () => {} })

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User>(null)
  useEffect(() => {
    const t = localStorage.getItem('token')
    if (t) {
      fetch('/api/me', { headers: { Authorization: 'Bearer ' + t } })
        .then(r => r.ok ? r.json() : null)
        .then(d => { if (d) setUser(d) })
        .catch(() => {})
    }
  }, [])
  const login = async (username: string, password: string) => {
    const r = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password }) })
    if (!r.ok) throw new Error('Login failed')
    const { token, user } = await r.json()
    localStorage.setItem('token', token)
    setUser(user)
  }
  const logout = () => { localStorage.removeItem('token'); setUser(null) }
  return <Ctx.Provider value={{ user, login, logout }}>{children}</Ctx.Provider>
}
export const useAuth = () => useContext(Ctx)
