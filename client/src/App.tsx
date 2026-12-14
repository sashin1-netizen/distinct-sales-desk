import { Routes, Route, Navigate } from 'react-router-dom'
import Layout from './components/Layout'
import Dashboard from './pages/Dashboard'
import NextBestCall from './pages/NextBestCall'
import Coach from './pages/Coach'
import Assistant from './pages/Assistant'
import Signals from './pages/Signals'
import CRM from './pages/CRM'
import CompanyDetail from './pages/CompanyDetail'
import CallLog from './pages/CallLog'
import FollowUps from './pages/FollowUps'
import CallPrep from './pages/CallPrep'
import Objections from './pages/Objections'
import Calling from './pages/Calling'
import NextCall from './pages/NextCall'
import Research from './pages/Research'
import CrmIntegration from './pages/CrmIntegration'
import LeadRecovery from './pages/LeadRecovery'
import EmailAssistant from './pages/EmailAssistant'
import Handoff from './pages/Handoff'
import Reports from './pages/Reports'
import Settings from './pages/Settings'
import Integrations from './pages/Integrations'
import Login from './pages/Login'
import { useAuth } from './lib/auth'

export default function App() {
  const { user } = useAuth()
  if (!user) return <Login />
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/next" element={<NextBestCall />} />
        <Route path="/coach" element={<Coach />} />
        <Route path="/assistant" element={<Assistant />} />
        <Route path="/signals" element={<Signals />} />
        <Route path="/signals/:id" element={<Signals />} />
        <Route path="/crm" element={<CRM />} />
        <Route path="/crm/:id" element={<CompanyDetail />} />
        <Route path="/callprep" element={<CallPrep />} />
        <Route path="/callprep/:id" element={<CallPrep />} />
        <Route path="/calls" element={<CallLog />} />
        <Route path="/followups" element={<FollowUps />} />
        <Route path="/recovery" element={<LeadRecovery />} />
        <Route path="/objections" element={<Objections />} />
        <Route path="/calling" element={<Calling />} />
        <Route path="/calling/next" element={<NextCall />} />
        <Route path="/research" element={<Research />} />
        <Route path="/crm-integration" element={<CrmIntegration />} />
        <Route path="/calling/:firmId" element={<Calling />} />
        <Route path="/email" element={<EmailAssistant />} />
        <Route path="/handoff" element={<Handoff />} />
        <Route path="/reports" element={<Reports />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/integrations" element={<Integrations />} />
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
    </Layout>
  )
}
