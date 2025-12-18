'use client'

import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useRouter } from 'next/navigation'
import Link from 'next/link'

type Profile = {
  id: string
  username: string
  display_name: string | null
  avatar_url: string | null
}

export default function MePage() {
  const router = useRouter()

  const [userId, setUserId] = useState('')
  const [email, setEmail] = useState('')

  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)

  const [username, setUsername] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [avatarFile, setAvatarFile] = useState<File | null>(null)

  const safeUsername = useMemo(() => {
    return username
      .trim()
      .toLowerCase()
      .replace(/^@+/, '')
      .replace(/[^a-z0-9_]/g, '')
  }, [username])

  useEffect(() => {
    ;(async () => {
      const { data, error } = await supabase.auth.getUser()
      if (error || !data.user) {
        router.push('/login')
        return
      }

      setUserId(data.user.id)
      setEmail(data.user.email || '')

      const prof = await supabase
        .from('profiles')
        .select('id, username, display_name, avatar_url')
        .eq('id', data.user.id)
        .maybeSingle()

      if (prof.data) {
        setProfile(prof.data as Profile)
        setUsername(prof.data.username)
        setDisplayName(prof.data.display_name || '')
      }

      setLoading(false)
    })()
  }, [router])

  const logout = async () => {
    await supabase.auth.signOut()
    router.push('/login')
  }

  // 1) загрузка аватарки в Supabase Storage (bucket: avatars)
  const uploadAvatar = async (): Promise<string | null> => {
    if (!avatarFile || !userId) return profile?.avatar_url ?? null

    const ext = avatarFile.name.split('.').pop() || 'png'
    const path = `${userId}/${Date.now()}.${ext}`

    const up = await supabase.storage.from('avatars').upload(path, avatarFile, {
      upsert: true,
    })

    if (up.error) {
      alert(up.error.message)
      return null
    }

    const { data } = supabase.storage.from('avatars').getPublicUrl(path)
    return data.publicUrl
  }

  // 2) сохранение профиля через API, с передачей access_token
  const saveProfile = async () => {
    if (!safeUsername || safeUsername.length < 3) {
      alert('Username минимум 3 символа (латиница/цифры/_)')
      return
    }

    const { data: sess } = await supabase.auth.getSession()
    const token = sess.session?.access_token
    if (!token) {
      alert('Нет сессии. Перезайди через /login')
      return
    }

    const avatarUrl = await uploadAvatar()
    if (avatarFile && !avatarUrl) return

    const res = await fetch('/api/profile', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        username: safeUsername,
        display_name: displayName.trim() || null,
        avatar_url: avatarUrl ?? null,
      }),
    })

    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      alert(data.error || 'Ошибка сохранения')
      return
    }

    const prof = await supabase
      .from('profiles')
      .select('id, username, display_name, avatar_url')
      .eq('id', userId)
      .maybeSingle()

    if (prof.data) setProfile(prof.data as Profile)

    alert('Профиль сохранён ✅')
  }

  if (loading) return <div className="p-6">Загрузка...</div>

  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <div className="w-full max-w-md space-y-4">
        {/* HEADER */}
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-2xl font-bold">Связаны — профиль</h1>

          <div className="flex gap-2">
            <Link
              href="/chats"
              className="rounded border px-3 py-2 hover:bg-white/5"
            >
              Чаты
            </Link>

            <button
              className="rounded border px-3 py-2 hover:bg-white/5"
              onClick={logout}
            >
              Выйти
            </button>
          </div>
        </div>

        <div className="rounded border p-3">
          <div className="text-sm opacity-70">Ты вошёл как:</div>
          <div className="font-mono break-all">{email}</div>
        </div>

        <div className="rounded border p-4 space-y-3">
          <div className="text-lg font-semibold">Твой профиль</div>

          <label className="block text-sm opacity-80">Username</label>
          <input
            className="w-full rounded border p-2 font-mono"
            placeholder="@dimka"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
          <div className="text-xs opacity-60">
            Будет: <span className="font-mono">@{safeUsername || '...'}</span>
          </div>

          <label className="block text-sm opacity-80">Имя</label>
          <input
            className="w-full rounded border p-2"
            placeholder="Дима"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
          />

          <label className="block text-sm opacity-80">Аватарка</label>
          <input
            type="file"
            accept="image/*"
            onChange={(e) => setAvatarFile(e.target.files?.[0] ?? null)}
          />

          {profile?.avatar_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={profile.avatar_url}
              alt="avatar"
              className="h-16 w-16 rounded-full border object-cover"
            />
          ) : (
            <div className="text-sm opacity-60">Аватарки пока нет</div>
          )}

          <button
            className="w-full rounded bg-black p-2 text-white"
            onClick={saveProfile}
          >
            Сохранить
          </button>
        </div>
      </div>
    </div>
  )
}
