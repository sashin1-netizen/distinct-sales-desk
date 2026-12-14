import { useState } from 'react'
import { useAuth } from '../lib/auth'

export default function Login() {
  const { login } = useAuth()
  const [u, setU] = useState('sashin')
  const [p, setP] = useState('changeme')
  const [err, setErr] = useState('')
  const [loading, setLoading] = useState(false)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true); setErr('')
    try { await login(u, p) } catch (e: any) { setErr(e.message) }
    setLoading(false)
  }
  return (
    <div className="min-h-screen flex items-center justify-center bg-brand-900">
      <form onSubmit={submit} className="bg-white p-8 rounded-lg shadow w-96 space-y-4">
        <h1 className="text-2xl font-bold text-brand-900">Distinct Sales Desk</h1>
        <p className="text-sm text-slate-500">Sign in to your SDR workspace</p>
        <input className="w-full border rounded px-3 py-2" value={u} onChange={e=>setU(e.target.value)} placeholder="Username" />
        <input className="w-full border rounded px-3 py-2" type="password" value={p} onChange={e=>setP(e.target.value)} placeholder="Password" />
        {err && <div className="text-red-600 text-sm">{err}</div>}
        <button disabled={loading} className="w-full bg-brand-600 text-white py-2 rounded hover:bg-brand-700">{loading?'Signing in...':'Sign in'}</button>
        <p className="text-xs text-slate-400">Default: sashin / changeme</p>
      </form>
    </div>
  )
}
