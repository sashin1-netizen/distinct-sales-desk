const BASE = ''
export function token() { return localStorage.getItem('token') }
export async function api(path: string, opts: RequestInit = {}) {
  const t = token()
  const headers: Record<string, string> = { 'Content-Type': 'application/json', ...(opts.headers as any) }
  if (t) headers.Authorization = 'Bearer ' + t
  const r = await fetch(BASE + path, { ...opts, headers })
  if (!r.ok) { const e = await r.json().catch(() => ({ error: r.statusText })); throw new Error(e.error || r.statusText) }
  if (r.status === 204) return null
  const ct = r.headers.get('content-type') || ''
  if (ct.includes('application/json')) return r.json()
  return r.text()
}
export async function upload(path: string, file: File, extra?: Record<string,string>) {
  const t = token()
  const fd = new FormData()
  fd.append('file', file)
  if (extra) for (const k in extra) fd.append(k, extra[k])
  const r = await fetch(BASE + path, { method: 'POST', headers: t ? { Authorization: 'Bearer ' + t } : {}, body: fd })
  if (!r.ok) { const e = await r.json().catch(() => ({ error: r.statusText })); throw new Error(e.error || r.statusText) }
  return r.json()
}
