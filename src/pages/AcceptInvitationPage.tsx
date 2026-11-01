import { useState, type FormEvent } from 'react'
import { useSearchParams, useNavigate } from 'react-router-dom'
import { Eye, EyeOff } from 'lucide-react'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { InlineNotice } from '../components/ui/InlineNotice'
import { Input } from '../components/ui/Input'
import { browserApiRequest } from '../services/browser-api'

export function AcceptInvitationPage() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmation, setShowConfirmation] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [complete, setComplete] = useState(false)
  const token = searchParams.get('token') ?? ''

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError(null)
    if (password.length < 12) return setError('Password must contain at least 12 characters.')
    if (password !== confirmation) return setError('Passwords do not match.')
    try {
      await browserApiRequest('/auth/accept-invitation', { method: 'POST', body: JSON.stringify({ token, password }) })
      setComplete(true)
    } catch (acceptError) {
      setError(acceptError instanceof Error ? acceptError.message : 'Unable to activate this invitation.')
    }
  }

  return <main className="grid min-h-screen place-items-center bg-surface-canvas px-4 py-8"><Card padding="lg" className="w-full max-w-[430px] shadow-sm"><h1 className="text-center text-[24px] font-bold text-text-primary">Activate driver account</h1>{complete ? <div className="grid gap-4"><InlineNotice tone="success">Your password was created. You can now sign in to the driver portal.</InlineNotice><Button onClick={() => navigate('/login')}>Go to sign in</Button></div> : <form className="mt-6 grid gap-4" onSubmit={(event) => void submit(event)}>{error && <InlineNotice tone="danger">{error}</InlineNotice>}<Input label="New password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" required value={password} onChange={(event) => setPassword(event.target.value)} endAdornment={<button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword((visible) => !visible)} className="rounded p-1 text-text-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary">{showPassword ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}</button>} /><Input label="Confirm password" type={showConfirmation ? 'text' : 'password'} autoComplete="new-password" required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} endAdornment={<button type="button" aria-label={showConfirmation ? 'Hide confirmation password' : 'Show confirmation password'} onClick={() => setShowConfirmation((visible) => !visible)} className="rounded p-1 text-text-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary">{showConfirmation ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}</button>} /><Button type="submit" disabled={!token}>Set password</Button></form>}</Card></main>
}
