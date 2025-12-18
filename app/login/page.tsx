'use client'

import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { useRouter } from 'next/navigation'

export default function LoginPage() {
  const router = useRouter()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const onLogin = async () => {
    setError(null)
    const e = email.trim()
    if (!e || !password) {
      setError('Заполни email и пароль')
      return
    }

    setLoading(true)
    const { error } = await supabase.auth.signInWithPassword({
      email: e,
      password,
    })
    setLoading(false)

    if (error) {
      setError(error.message)
      return
    }

    router.push('/chats')
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <div className="w-full max-w-sm rounded border p-5 space-y-4">
        <div>
          <div className="text-2xl font-bold">Вход</div>
          <div className="text-sm opacity-70">Зайди в аккаунт, чтобы открыть чаты</div>
        </div>

        <div className="space-y-2">
          <label className="block text-sm opacity-80">Email</label>
          <input
            className="w-full rounded border p-2"
            type="email"
            autoComplete="email"
            placeholder="you@mail.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />

          <label className="block text-sm opacity-80">Пароль</label>
          <input
            className="w-full rounded border p-2"
            type="password"
            autoComplete="current-password"
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && onLogin()}
          />
        </div>

        {error && (
          <div className="rounded border p-2 text-sm">
            <span className="opacity-80">Ошибка:</span> {error}
          </div>
        )}

        <button
          className="w-full rounded bg-black text-white p-2 disabled:opacity-60"
          onClick={onLogin}
          disabled={loading}
        >
          {loading ? 'Входим…' : 'Войти'}
        </button>

        <button
          className="w-full rounded border p-2"
          onClick={() => router.push('/register')}
          disabled={loading}
        >
          Нет аккаунта? Регистрация
        </button>
      </div>
    </div>
  )
}
