'use client'

import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { useRouter } from 'next/navigation'

export default function RegisterPage() {
  const router = useRouter()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [ok, setOk] = useState<string | null>(null)

  const onRegister = async () => {
    setError(null)
    setOk(null)

    const e = email.trim()
    if (!e || !password) {
      setError('Заполни email и пароль')
      return
    }
    if (password.length < 6) {
      setError('Пароль минимум 6 символов')
      return
    }

    setLoading(true)
    const { error } = await supabase.auth.signUp({
      email: e,
      password,
    })
    setLoading(false)

    if (error) {
      setError(error.message)
      return
    }

    // если confirm email включён — юзер увидит письмо
    setOk('Готово ✅ Теперь можно логиниться (или подтверди почту, если пришло письмо).')
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <div className="w-full max-w-sm rounded border p-5 space-y-4">
        <div>
          <div className="text-2xl font-bold">Регистрация</div>
          <div className="text-sm opacity-70">Создай аккаунт, чтобы начать чатиться</div>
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
            autoComplete="new-password"
            placeholder="минимум 6 символов"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && onRegister()}
          />
        </div>

        {error && (
          <div className="rounded border p-2 text-sm">
            <span className="opacity-80">Ошибка:</span> {error}
          </div>
        )}

        {ok && <div className="rounded border p-2 text-sm">{ok}</div>}

        <button
          className="w-full rounded bg-black text-white p-2 disabled:opacity-60"
          onClick={onRegister}
          disabled={loading}
        >
          {loading ? 'Создаём…' : 'Создать аккаунт'}
        </button>

        <button
          className="w-full rounded border p-2"
          onClick={() => router.push('/login')}
          disabled={loading}
        >
          Уже есть аккаунт? Войти
        </button>
      </div>
    </div>
  )
}
