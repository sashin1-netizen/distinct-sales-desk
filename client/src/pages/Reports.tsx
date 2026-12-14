import { useQuery } from '@tanstack/react-query'
import { api } from '../lib/api'

export default function Reports() {
  const { data: daily } = useQuery({ queryKey: ['daily'], queryFn: () => api('/api/reports/daily') })
  const { data: eod } = useQuery({ queryKey: ['eod2'], queryFn: () => api('/api/reports/endofday') })
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Reports</h1>
      <div className="bg-white rounded-lg shadow p-4">
        <h2 className="font-semibold mb-2">Today's metrics</h2>
        <pre className="text-sm whitespace-pre-wrap">{JSON.stringify(daily, null, 2)}</pre>
      </div>
      <div className="bg-white rounded-lg shadow p-4">
        <h2 className="font-semibold mb-2">End-of-day report</h2>
        <pre className="text-sm whitespace-pre-wrap">{eod?.text}</pre>
      </div>
    </div>
  )
}
