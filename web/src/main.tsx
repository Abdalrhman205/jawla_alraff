import './index.css'

if (import.meta.env.MODE === 'demo') void import('./demo/main')
else void import('./start')
