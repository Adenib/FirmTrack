'use client'

import { useEffect } from 'react'

// Tells the server this staff member has the Creator Console open. Pings
// straight away, then every minute, but only while the tab is visible.
export default function PresencePing() {
  useEffect(() => {
    const ping = () => {
      if (document.visibilityState === 'visible') {
        fetch('/api/creator/presence', { method: 'POST' }).catch(() => {})
      }
    }
    ping()
    const interval = setInterval(ping, 60_000)
    document.addEventListener('visibilitychange', ping)
    return () => {
      clearInterval(interval)
      document.removeEventListener('visibilitychange', ping)
    }
  }, [])
  return null
}
