import { useState, type FormEvent } from 'react'
import { useMutation } from '@tanstack/react-query'
import { api, errorMessage } from '../api'

export default function AuthScreen({
  onAuthenticated,
}: {
  onAuthenticated: (username: string) => void
}) {
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  function sendCredentials() {
    if (mode === 'register') return api.register(username, email, password)
    return api.login(username, password)
  }

  const auth = useMutation({
    mutationFn: sendCredentials,
    onSuccess: (data) => {
      localStorage.setItem('pokearena_token', data.token)
      localStorage.setItem('pokearena_username', data.username)
      onAuthenticated(data.username)
    },
    onError: (e) => setError(errorMessage(e)),
  })
  const submit = (event: FormEvent) => {
    event.preventDefault()
    setError('')
    auth.mutate()
  }
  return (
    <main className="auth-shell">
      <section className="auth-card" aria-labelledby="auth-title">
        <div className="brand-mark" aria-hidden="true">
          <span />
        </div>
        <h1 id="auth-title">
          Poké<span>Arena</span>
        </h1>
        <p className="muted">
          Inicia sesión para guardar tus equipos y simular batallas.
        </p>
        <div className="auth-tabs" role="group" aria-label="Tipo de acceso">
          <button
            className={mode === 'login' ? 'active' : ''}
            aria-pressed={mode === 'login'}
            onClick={() => {
              setMode('login')
              setError('')
            }}
            type="button"
          >
            Iniciar sesión
          </button>
          <button
            className={mode === 'register' ? 'active' : ''}
            aria-pressed={mode === 'register'}
            onClick={() => {
              setMode('register')
              setError('')
            }}
            type="button"
          >
            Crear cuenta
          </button>
        </div>
        <form onSubmit={submit} className="form-stack">
          {mode === 'register' && (
            <label>
              Correo electrónico
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                required
              />
            </label>
          )}
          <label>
            Nombre de entrenador
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              minLength={3}
              required
            />
          </label>
          <label>
            Contraseña
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={
                mode === 'login' ? 'current-password' : 'new-password'
              }
              minLength={8}
              required
            />
          </label>
          {error && (
            <p className="error-banner" role="alert">
              {error}
            </p>
          )}
          <button className="primary wide" disabled={auth.isPending}>
            {auth.isPending
              ? 'Conectando…'
              : mode === 'login'
                ? 'Entrar a la arena'
                : 'Registrar entrenador'}
          </button>
        </form>
      </section>
    </main>
  )
}
