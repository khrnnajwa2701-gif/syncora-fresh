import { useEffect, useState } from 'react'

const statusLabels = {
  checking: 'Memeriksa backend...',
  online: 'Backend terhubung',
  offline: 'Backend tidak terhubung',
}

function App() {
  const [status, setStatus] = useState('checking')

  useEffect(() => {
    fetch('/api/health')
      .then((response) => {
        if (!response.ok) throw new Error('Backend error')
        return response.json()
      })
      .then((data) => setStatus(data.status === 'ok' ? 'online' : 'offline'))
      .catch(() => setStatus('offline'))
  }, [])

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-950 px-4 text-center">
      <h1 className="text-5xl font-bold tracking-widest text-cyan-300">SYNCORA</h1>
      <p className="text-slate-300">{statusLabels[status]}</p>
    </main>
  )
}

export default App
