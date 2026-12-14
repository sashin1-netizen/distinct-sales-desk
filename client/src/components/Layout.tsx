import { NavLink, useNavigate, Link } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { LayoutDashboard, Users, Phone, Calendar, Search, Mail, FileText, BarChart3, Settings, LogOut, Target, MessageSquare, Radio, AlertTriangle, Menu, X, MessageCircle, Plug } from 'lucide-react'
import { useState } from 'react'

const nav = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/next', label: 'Next best call', icon: Target },
  { to: '/coach', label: 'Call coach', icon: MessageSquare },
  { to: '/assistant', label: 'Daily assistant', icon: MessageCircle },
  { to: '/signals', label: 'Signals & qualification', icon: Radio },
  { to: '/crm', label: 'CRM', icon: Users },
  { to: '/recovery', label: 'Lead recovery', icon: Search },
  { to: '/callprep', label: 'Call prep', icon: FileText },
  { to: '/calls', label: 'Call log', icon: Phone },
  { to: '/followups', label: 'Follow-ups', icon: Calendar },
  { to: '/objections', label: 'Objections', icon: FileText },
  { to: '/calling', label: 'Calling', icon: Phone },
  { to: '/calling/next', label: 'NEXT CALL', icon: Target },
  { to: '/research', label: 'Research', icon: Search },
  { to: '/crm-integration', label: 'CRM Integration', icon: Plug },
  { to: '/email', label: 'Email', icon: Mail },
  { to: '/handoff', label: 'Handoff', icon: FileText },
  { to: '/reports', label: 'Reports', icon: BarChart3 },
  { to: '/settings', label: 'Settings', icon: Settings },
  { to: '/integrations', label: 'Integrations', icon: Plug },
]

export default function Layout({ children }: { children: React.ReactNode }) {
  const { logout, user } = useAuth()
  const navg = useNavigate()
  const [open, setOpen] = useState(false)
  return (
    <div className="min-h-screen flex bg-slate-50">
      {open && <div className="fixed inset-0 bg-black/40 z-30 md:hidden" onClick={() => setOpen(false)} />}
      <aside className={`fixed md:static z-40 inset-y-0 left-0 w-64 bg-slate-900 text-slate-100 flex flex-col transform transition-transform ${open ? 'translate-x-0' : '-translate-x-full md:translate-x-0'} ${open ? 'pointer-events-auto' : 'pointer-events-none md:pointer-events-auto'}`}>
        <div className="px-5 py-5 border-b border-slate-800 flex items-center justify-between">
          <div>
            <div className="font-bold text-lg text-white">Distinct Sales Desk</div>
            <div className="text-xs text-slate-400">Legal SDR OS</div>
          </div>
          <button className="md:hidden" onClick={() => setOpen(false)}><X size={18} /></button>
        </div>
        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {nav.map(n => (
            <NavLink key={n.to} to={n.to} onClick={() => setOpen(false)} className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition ${isActive ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white'}`}>
              <n.icon size={17} /> {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="p-4 border-t border-slate-800 text-xs">
          <div className="mb-2 text-slate-300">{user?.username}</div>
          <button onClick={() => { logout(); navg('/login') }} className="flex items-center gap-2 text-slate-400 hover:text-red-300">
            <LogOut size={14} /> Sign out
          </button>
        </div>
      </aside>
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-slate-200 px-4 md:px-6 py-3 flex items-center justify-between sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <button className="md:hidden relative z-50" onClick={() => setOpen(true)} aria-label="Open menu"><Menu size={20} /></button>
            <h1 className="text-lg font-semibold text-slate-800">Distinct Sales Desk</h1>
          </div>
          <div className="text-sm text-slate-500">{user?.username}</div>
        </header>
        <main className="flex-1 p-4 md:p-6 overflow-y-auto">
          {user?.must_change_password && (
            <div className="mb-4 bg-amber-50 border border-amber-200 text-amber-800 rounded-lg p-3 flex items-center gap-2 text-sm">
              <AlertTriangle size={16} />
              Your password is still the default. Please change it in <Link to="/settings" className="underline font-medium">Settings</Link>.
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  )
}
