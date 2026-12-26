import { useState, type ReactNode } from 'react'
import { friendly, appUrl, sb, store } from '../lib'
import { Btn, IconBtn, Mark, toast, useTheme } from '../ui'
import { InstallButton } from '../install'
import { Moon, Sun } from 'lucide-react'

function Frame({ children }: { children: ReactNode }) {
  const { dark, setTheme } = useTheme()
  return <div className="auth"><div className="auth-door" aria-hidden><div className="arch"><i /><i /><i /><i /><i /></div></div>
    <div className="auth-side"><div className="row between"><div className="brand"><Mark /><span>Hangar</span></div><IconBtn icon={dark ? Sun : Moon} label={dark ? 'Switch to light mode' : 'Switch to dark mode'} onClick={() => setTheme(dark ? 'light' : 'dark')} /></div>
      <div className="auth-form">{children}</div><InstallButton look="quiet" /></div></div>
}
export function AuthPage({ expired }: { expired: boolean }) {
  const invited = new URLSearchParams(location.search).has('join')
  const [mode, setMode] = useState<'in' | 'up' | 'reset'>(invited ? 'up' : 'in'), [busy, setBusy] = useState(false), [unconfirmed, setUnconfirmed] = useState(''), [note, setNote] = useState(''), [err, setErr] = useState(expired ? 'That reset link has expired. Ask for a new one below.' : '')
  const swap = (m: typeof mode) => { setMode(m); setUnconfirmed(''); setErr(''); setNote('') }
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget), email = String(f.get('email')).trim(), password = String(f.get('password') ?? '')
    setBusy(true); setErr(''); setNote(''); setUnconfirmed('')
    const invite = new URLSearchParams(location.search).get('join'); if (invite) store.set('join', invite) // survives the trip through the inbox
    const r = mode === 'in' ? await sb.auth.signInWithPassword({ email, password })
      : mode === 'up' ? await sb.auth.signUp({ email, password, options: { data: { name: String(f.get('name')).trim() }, emailRedirectTo: appUrl } })
      : await sb.auth.resetPasswordForEmail(email, { redirectTo: appUrl })
    if (r.error) { setErr(friendly(r.error.message)); if (/not confirmed/i.test(r.error.message)) setUnconfirmed(email) }
    else if (mode === 'reset') setNote('If that email has an account, a reset link is on its way.')
    else if (mode === 'up' && !(r.data as any).session) { setNote(`We sent a link to ${email}. Open it to finish creating your account. If it isn't there, check your spam folder.`); setUnconfirmed(email) }
    setBusy(false)
  }
  return <Frame><h1>{mode === 'up' ? (invited ? 'Create an account to join your team' : 'Create your account') : mode === 'reset' ? 'Reset your password' : 'Every project, parked in one place'}</h1>
    {mode === 'in' && <p className="dim">Files, docs, whiteboards, photo editing, video, audio, tasks and chat, shared with your team.</p>}
    <form onSubmit={submit} key={mode}>
      {mode === 'up' && <label className="field"><span>Name</span><input name="name" autoComplete="name" maxLength={60} required dir="auto" /></label>}
      <label className="field"><span>Email</span><input name="email" type="email" autoComplete="email" required /></label>
      {mode !== 'reset' && <label className="field"><span>Password</span><input name="password" type="password" autoComplete={mode === 'up' ? 'new-password' : 'current-password'} minLength={mode === 'up' ? 8 : undefined} required />{mode === 'up' && <small>At least 8 characters</small>}</label>}
      {err && <p className="error" role="alert">{err}</p>}{note && <p className="note" role="status">{note}</p>}
      {unconfirmed && <Btn onClick={async () => { const r = await sb.auth.resend({ type: 'signup', email: unconfirmed, options: { emailRedirectTo: appUrl } }); if (r.error) { setNote(''); setErr(friendly(r.error.message)) } else { setErr(''); setNote(`Sent a new link to ${unconfirmed}.`) } }}>Send the email again</Btn>}
      <Btn look="main" type="submit" disabled={busy}>{busy ? 'One moment' : mode === 'up' ? 'Create account' : mode === 'reset' ? 'Send reset link' : 'Sign in'}</Btn>
    </form>
    <div className="auth-links">{mode === 'in' ? <><button onClick={() => swap('up')}>Create an account</button><button onClick={() => swap('reset')}>Forgot password?</button></> : <button onClick={() => swap('in')}>I already have an account</button>}</div>
  </Frame>
}
export function NewPassword({ done }: { done: () => void }) {
  const [err, setErr] = useState('')
  return <Frame><h1>Choose a new password</h1><form onSubmit={async e => { e.preventDefault(); const r = await sb.auth.updateUser({ password: String(new FormData(e.currentTarget).get('password')) }); if (r.error) setErr(friendly(r.error.message)); else { toast('Password changed'); done() } }}>
    <label className="field"><span>New password</span><input name="password" type="password" autoComplete="new-password" minLength={8} required /><small>At least 8 characters</small></label>
    {err && <p className="error" role="alert">{err}</p>}<Btn look="main" type="submit">Save password</Btn></form></Frame>
}
