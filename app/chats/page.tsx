'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useRouter } from 'next/navigation'

type ProfileLite = {
  id: string
  username: string
  display_name: string | null
  avatar_url: string | null
}

type MessageRow = {
  id: string
  chat_id: string
  sender_id: string
  body: string
  created_at: string
}

type ChatItem = {
  id: string
  title: string
  other: ProfileLite | null
}

export default function ChatsPage() {
  const router = useRouter()

  const [loading, setLoading] = useState(true)

  const [email, setEmail] = useState('')
  const [meId, setMeId] = useState('')
  const [myUsername, setMyUsername] = useState('')

  const [search, setSearch] = useState('')
  const cleanSearch = useMemo(
    () =>
      search
        .trim()
        .toLowerCase()
        .replace(/^@+/, '')
        .replace(/[^a-z0-9_]/g, ''),
    [search]
  )

  const [chats, setChats] = useState<ChatItem[]>([])
  const [activeChatId, setActiveChatId] = useState<string | null>(null)

  const [messages, setMessages] = useState<MessageRow[]>([])
  const [text, setText] = useState('')

  // Попап профиля собеседника
  const [showOtherProfile, setShowOtherProfile] = useState(false)

  const activeChat = useMemo(
    () => chats.find((c) => c.id === activeChatId) || null,
    [chats, activeChatId]
  )

  // скролл вниз внутри окна сообщений
  const listRef = useRef<HTMLDivElement | null>(null)
  const scrollToBottom = () => {
    const el = listRef.current
    if (!el) return
    el.scrollTop = el.scrollHeight
  }

  const logout = async () => {
    await supabase.auth.signOut()
    router.push('/login')
  }
  const goProfile = () => router.push('/me')

  // -----------------------------
  // INIT: user + my profile + chats
  // -----------------------------
  useEffect(() => {
    ;(async () => {
      const { data, error } = await supabase.auth.getUser()
      if (error || !data.user) {
        router.push('/login')
        return
      }

      setMeId(data.user.id)
      setEmail(data.user.email || '')

      const prof = await supabase
        .from('profiles')
        .select('username')
        .eq('id', data.user.id)
        .maybeSingle()

      setMyUsername(prof.data?.username || '')

      await loadChats(data.user.id)
      setLoading(false)
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router])

  // -----------------------------
  // LOAD CHATS: без join вообще
  // -----------------------------
  const loadChats = async (uid: string) => {
    // 1) мои чаты
    const mem = await supabase
      .from('chat_members')
      .select('chat_id, joined_at')
      .eq('user_id', uid)
      .order('joined_at', { ascending: false })

    const chatIds = (mem.data || [])
      .map((r: any) => r.chat_id)
      .filter(Boolean) as string[]

    if (chatIds.length === 0) {
      setChats([])
      setActiveChatId(null)
      return
    }

    // 2) все участники этих чатов
    const allMembers = await supabase
      .from('chat_members')
      .select('chat_id, user_id')
      .in('chat_id', chatIds)

    const rows = (allMembers.data || []) as { chat_id: string; user_id: string }[]

    // 3) в каждом чате ищем "другого" участника
    const otherIdByChat: Record<string, string> = {}
    for (const chatId of chatIds) {
      const members = rows.filter((r) => r.chat_id === chatId).map((r) => r.user_id)
      const otherId = members.find((id) => id !== uid) || ''
      if (otherId) otherIdByChat[chatId] = otherId
    }

    const otherIds = Array.from(new Set(Object.values(otherIdByChat))).filter(Boolean)
    const profilesRes = otherIds.length
      ? await supabase
          .from('profiles')
          .select('id, username, display_name, avatar_url')
          .in('id', otherIds)
      : { data: [] as ProfileLite[] }

    const profById: Record<string, ProfileLite> = {}
    for (const p of profilesRes.data || []) profById[p.id] = p

    const mapped: ChatItem[] = chatIds.map((id) => {
      const otherId = otherIdByChat[id]
      const other = otherId ? profById[otherId] || null : null

      const title =
        other?.display_name?.trim() ||
        (other?.username ? `@${other.username}` : null) ||
        'Личка'

      return { id, title, other }
    })

    setChats(mapped)
    if (!activeChatId && mapped[0]?.id) setActiveChatId(mapped[0].id)
  }

  // -----------------------------
  // LOAD MESSAGES
  // -----------------------------
  useEffect(() => {
    if (!activeChatId) return
    ;(async () => {
      const res = await supabase
        .from('messages')
        .select('id, chat_id, sender_id, body, created_at')
        .eq('chat_id', activeChatId)
        .order('created_at', { ascending: true })

      setMessages((res.data || []) as any as MessageRow[])
      // после загрузки — вниз
      setTimeout(scrollToBottom, 0)
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeChatId])

  useEffect(() => {
    // при каждом добавлении сообщений — вниз
    setTimeout(scrollToBottom, 0)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages.length])

  // -----------------------------
  // START DM (через API)
  // -----------------------------
  const startDM = async () => {
    if (!cleanSearch) return

    const { data: sess } = await supabase.auth.getSession()
    const token = sess.session?.access_token
    if (!token) {
      alert('Нет сессии. Перезайди через /login')
      return
    }

    const res = await fetch('/api/dm', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ username: cleanSearch }),
    })

    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      alert(data.error || 'Ошибка создания чата')
      return
    }

    const chatId = data.chat_id as string
    setActiveChatId(chatId)
    await loadChats(meId)
  }

  // -----------------------------
  // SEND MESSAGE
  // -----------------------------
  const sendMessage = async () => {
    if (!activeChatId) return
    const body = text.trim()
    if (!body) return

    const ins = await supabase.from('messages').insert({
      chat_id: activeChatId,
      sender_id: meId,
      body,
    })

    if (ins.error) {
      alert(ins.error.message)
      return
    }

    setText('')

    // перезагрузим (пока без realtime)
    const res = await supabase
      .from('messages')
      .select('id, chat_id, sender_id, body, created_at')
      .eq('chat_id', activeChatId)
      .order('created_at', { ascending: true })

    setMessages((res.data || []) as any as MessageRow[])
  }

  if (loading) return <div className="p-6">Загрузка...</div>

  const other = activeChat?.other || null

  return (
    <div className="min-h-screen p-6 flex items-center justify-center">
      <div className="w-full max-w-5xl grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* LEFT */}
        <div className="rounded border p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h1 className="text-xl font-bold">Связаны — чаты</h1>
            <button className="rounded border px-3 py-2" onClick={goProfile}>
              Профиль
            </button>
          </div>

          <div className="rounded border p-3">
            <div className="text-sm opacity-70">Ты вошёл как:</div>
            <div className="font-mono break-all">{email}</div>
            <div className="text-sm opacity-70 mt-1">
              Твой юз: <span className="font-mono">@{myUsername || '...'}</span>
            </div>
          </div>

          <div className="flex gap-2">
            <input
              className="flex-1 rounded border p-2 font-mono"
              placeholder="@username"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <button className="rounded border px-3 py-2" onClick={startDM}>
              Найти
            </button>
          </div>

          <div className="pt-2">
            <div className="text-sm font-semibold mb-2">Чаты</div>

            {chats.length === 0 ? (
              <div className="text-sm opacity-70">
                Пусто. Вбей @username и нажми “Найти”
              </div>
            ) : (
              <div className="space-y-2">
                {chats.map((c) => {
                  const active = activeChatId === c.id
                  const ava = c.other?.avatar_url || null
                  const label =
                    c.other?.display_name?.trim() ||
                    (c.other?.username ? `@${c.other.username}` : null) ||
                    'Личка'

                  return (
                    <button
                      key={c.id}
                      onClick={() => {
                        setActiveChatId(c.id)
                        setShowOtherProfile(false)
                      }}
                      className={`w-full text-left rounded border p-2 flex gap-3 items-center ${
                        active ? 'bg-white text-black' : ''
                      }`}
                    >
                      <div
                        className={`h-10 w-10 rounded-full border flex items-center justify-center overflow-hidden ${
                          active ? 'border-black' : ''
                        }`}
                      >
                        {ava ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={ava}
                            alt="avatar"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <span className="text-sm opacity-70">?</span>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="font-semibold truncate">{label}</div>
                        <div className={`text-xs opacity-70 font-mono ${active ? 'text-black' : ''}`}>
                          {c.id.slice(0, 8)}…
                        </div>
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          <button className="w-full rounded border px-3 py-2" onClick={logout}>
            Выйти
          </button>
        </div>

        {/* RIGHT */}
        <div className="rounded border p-4 flex flex-col min-h-[520px]">
          {!activeChatId ? (
            <div className="opacity-70">Выбери чат слева</div>
          ) : (
            <>
              {/* header */}
              <div className="flex items-center justify-between gap-3 mb-3">
                <div className="min-w-0">
                  <div className="font-semibold truncate">
                    {other?.display_name?.trim() ||
                      (other?.username ? `@${other.username}` : 'Личка')}
                  </div>
                  <div className="text-xs opacity-70 font-mono">
                    чат: {activeChatId.slice(0, 8)}…
                  </div>
                </div>

                {/* other profile button */}
                <button
                  className="rounded border px-2 py-1 flex items-center gap-2"
                  onClick={() => setShowOtherProfile((v) => !v)}
                  title="Профиль собеседника"
                >
                  <div className="h-8 w-8 rounded-full border overflow-hidden flex items-center justify-center">
                    {other?.avatar_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={other.avatar_url}
                        alt="avatar"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span className="text-sm opacity-70">?</span>
                    )}
                  </div>
                  <div className="text-left leading-tight">
                    <div className="text-sm font-semibold">
                      {other?.display_name?.trim() || 'Пользователь'}
                    </div>
                    <div className="text-xs opacity-70 font-mono">
                      {other?.username ? `@${other.username}` : '...'}
                    </div>
                  </div>
                </button>
              </div>

              {/* profile popup */}
              {showOtherProfile && (
                <div className="mb-3 rounded border p-3">
                  <div className="flex items-center justify-between">
                    <div className="font-semibold">Профиль</div>
                    <button
                      className="rounded border px-2 py-1"
                      onClick={() => setShowOtherProfile(false)}
                    >
                      Закрыть
                    </button>
                  </div>

                  <div className="mt-3 flex items-center gap-3">
                    <div className="h-12 w-12 rounded-full border overflow-hidden flex items-center justify-center">
                      {other?.avatar_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={other.avatar_url}
                          alt="avatar"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <span className="text-sm opacity-70">?</span>
                      )}
                    </div>

                    <div>
                      <div className="font-semibold">
                        {other?.display_name?.trim() || 'Без имени'}
                      </div>
                      <div className="text-sm opacity-70 font-mono">
                        {other?.username ? `@${other.username}` : '...'}
                      </div>
                    </div>
                  </div>

                  <div className="text-xs opacity-60 mt-3">
                    (позже сюда можно добавить “пожаловаться/заблокировать/показать аву крупно”)
                  </div>
                </div>
              )}

              {/* messages */}
              <div
                ref={listRef}
                className="flex-1 overflow-y-auto rounded border p-3 space-y-2"
                style={{ maxHeight: 360 }}
              >
                {messages.length === 0 ? (
                  <div className="opacity-70 text-sm">Сообщений пока нет</div>
                ) : (
                  messages.map((m) => {
                    const mine = m.sender_id === meId
                    const name = mine
                      ? 'ты'
                      : other?.display_name?.trim() ||
                        (other?.username ? `@${other.username}` : 'пользователь')

                    return (
                      <div
                        key={m.id}
                        className={`max-w-[85%] rounded border p-2 ${
                          mine ? 'ml-auto bg-white text-black' : ''
                        }`}
                      >
                        <div className="text-xs opacity-70 font-mono mb-1">{name}</div>
                        <div className="whitespace-pre-wrap break-words">{m.body}</div>
                        <div className="text-[10px] opacity-60 mt-1">
                          {new Date(m.created_at).toLocaleString()}
                        </div>
                      </div>
                    )
                  })
                )}
              </div>

              {/* input */}
              <div className="mt-3 flex gap-2">
                <input
                  className="flex-1 rounded border p-2"
                  placeholder="Написать сообщение..."
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') sendMessage()
                  }}
                />
                <button className="rounded border px-4" onClick={sendMessage}>
                  Отпр
                </button>
              </div>

              <div className="text-xs opacity-60 mt-2">
                (эмодзи/ответы/редакт/ПКМ — следующим шагом, по одному пункту)
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
