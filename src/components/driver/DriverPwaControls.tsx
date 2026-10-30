import { Download, RefreshCw, Wifi, WifiOff } from 'lucide-react'
import { useState } from 'react'
import { useInstallPrompt } from '../../pwa/useInstallPrompt'
import { Button } from '../ui/Button'
import { StatusBadge } from '../ui/StatusBadge'

interface DriverPwaControlsProps {
  isOnline: boolean
  isRefreshing: boolean
}

export function DriverPwaControls({ isOnline, isRefreshing }: DriverPwaControlsProps) {
  const { canInstall, install } = useInstallPrompt()
  const [isInstalling, setIsInstalling] = useState(false)

  const handleInstall = async () => {
    setIsInstalling(true)
    try {
      await install()
    } finally {
      setIsInstalling(false)
    }
  }

  const status = !isOnline ? 'Offline' : isRefreshing ? 'Refreshing' : 'Online'
  const tone = !isOnline ? 'danger' : isRefreshing ? 'warning' : 'success'
  const StatusIcon = !isOnline ? WifiOff : isRefreshing ? RefreshCw : Wifi

  return <div className="flex flex-wrap items-center gap-2">
    <StatusBadge tone={tone} showDot><StatusIcon className={isRefreshing ? 'size-3 animate-spin' : 'size-3'} aria-hidden="true" />{status}</StatusBadge>
    {canInstall && <Button variant="secondary" isLoading={isInstalling} onClick={handleInstall}><Download size={15} aria-hidden="true" />Install app</Button>}
  </div>
}
