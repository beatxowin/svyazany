'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { supabase } from '../../lib/supabase'

type Msg = {
  id: string
  body: string
  sender_id: string | null
  created_at: string
}

type Profile = {
  id: string
  username: string
  display_name: string | null
  avatar_url: string | null
}

export default function ChatPage({ params }: { params: { id: string } }) {
  const chatId = params.id

  const [me, setMe] = useState<string>('')
  const [text, setText] = useState('')
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [profilesById, setProfilesById] = useState<Record<string, Profile>>({})
  const [loading, setLoading] = useState(true)

  const meLabel = useMemo(() => 'Вы', [])

  useEffect(() => {
    ;(async () => {
      setLoading(true)

      const { data } = await supabase.auth.getUser()
      const myId = data.user?.id || ''
      setMe(myId)

      await Promise.all([loadMessages(), loadMemberProfiles()])

      // realtime: новые сообщения
      const channel = supabase
        .channel(`messages:${chatId}`)
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'messages',
            filter: `chat_id=eq.${chatId}`,
          },
          (payload) => {
            const newMsg = payload.new as any as Msg
            setMsgs((prev) => [...prev, newMsg])

            // если профиля отправителя ещё нет — подтянем (на всякий)
            if (newMsg.sender_id && !profilesById[newMsg.sender_id]) {
              fetchProfileById(newMsg.sender_id)
            }
          }
        )
        .subscribe()

      setLoading(false)

      return () => {
        supabase.removeChannel(channel)
      }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chatId])

  async function loadMessages() {
    const { data, error } = await supabase
      .from('messages')
      .select('id, body, sender_id, created_at')
      .eq('chat_id', chatId)
      .order('created_at', { ascending: true })

    if (!error && data) setMsgs(data as any)
  }

  async function loadMemberProfiles() {
    // берём участников чата
    const { data: members, error: memErr } = await supabase
      .from('chat_members')
      .select('user_id')
      .eq('chat_id', chatId)

    if (memErr || !members?.length) return

    const ids = members.map((m: any) => m.user_id)

    const { data: profs, error: profErr } = await supabase
      .from('profiles')
      .select('id, username, display_name, avatar_url')
      .in('id', ids)

    if (profErr || !profs) return

    const map: Record<string, Profile> = {}
    for (const p of profs as any) map[p.id] = p
    setProfilesById(map)
  }

  async function fetchProfileById(id: string) {
    const { data, error } = await supabase
      .from('profiles')
      .select('id, username, display_name, avatar_url')
      .eq('id', id)
      .maybeSingle()

    if (!error && data) {
      setProfilesById((prev) => ({ ...prev, [id]: data as any }))
    }
  }

  async function send() {
    const t = text.trim()
    if (!t) return
    if (!me) return alert('Нет сессии. Перезайди.')

    setText('')

    const { error } = await supabase.from('messages').insert({
      chat_id: chatId,
      sender_id: me,
      body: t,
    })

    if (error) alert(error.message)
  }

  const getSenderTitle = (senderId: string | null) => {
    if (!senderId) return 'Удалённый пользователь'
    if (senderId === me) return meLabel
    const p = profilesById[senderId]
    if (!p) return '...'
    return p.display_name?.trim() || `@${p.username}`
  }

  const getSenderSubtitle = (senderId: string | null) => {
    if (!senderId || senderId === me) return ''
    const p = profilesById[senderId]
    if (!p) return ''
    return `@${p.username}`
  }

  const getAvatar = (senderId: string | null) => {
    if (!senderId) return null
    const p = profilesById[senderId]
    return p?.avatar_url ?? null
  }

  return (
    <div className="min-h-screen bg-black text-white">
      <div className="mx-auto max-w-5xl p-6">
        <div className="flex items-center justify-between gap-4">
          <Link className="rounded border px-4 py-2 hover:bg-white/5" href="/chats">
            ← Чаты
          </Link>
          <Link className="rounded border px-4 py-2 hover:bg-white/5" href="/me">
            Профиль
          </Link>
        </div>

        <div className="mt-6 rounded border p-4">
          <div className="text-sm opacity-70">Чат: {chatId}</div>

          <div className="mt-4 h-[60vh] overflow-y-auto space-y-3 rounded border p-3">
            {loading && <div className="opacity-70">Загрузка…</div>}

            {!loading &&
              msgs.map((m) => {
                const mine = m.sender_id === me
                const title = getSenderTitle(m.sender_id)
                const subtitle = getSenderSubtitle(m.sender_id)
                const avatar = getAvatar(m.sender_id)

                return (
                  <div key={m.id} className={`flex gap-2 ${mine ? 'justify-end' : 'justify-start'}`}>
                    {/* Avatar */}
                    {!mine && (
                      <div className="mt-6">
                        {avatar ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={avatar}
                            alt="avatar"
                            className="h-9 w-9 rounded-full border object-cover"
                          />
                        ) : (
                          <div className="h-9 w-9 rounded-full border grid place-items-center text-xs opacity-70">
                            ?
                          </div>
                        )}
                      </div>
                    )}

                    {/* Bubble */}
                    <div className={`max-w-[78%] rounded border p-2 ${mine ? 'bg-white/5' : ''}`}>
                      <div className="flex items-baseline gap-2">
                        <div className="text-xs font-semibold opacity-90">{title}</div>
                        {subtitle && <div className="text-[10px] opacity-60">{subtitle}</div>}
                      </div>

                      <div className="mt-1 text-sm whitespace-pre-wrap break-words">{m.body}</div>

                      <div className="mt-1 text-[10px] opacity-60">
                        {new Date(m.created_at).toLocaleString()}
                      </div>
                    </div>

                    {/* Avatar spacer for my messages */}
                    {mine && <div className="w-9" />}
                  </div>
                )
              })}
          </div>

          <div className="mt-3 flex gap-2">
            <input
              className="w-full rounded border bg-black p-2"
              placeholder="Сообщение…"
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') send()
              }}
            />
            <button className="rounded border px-4 hover:bg-white/5" onClick={send}>
              Отпр
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
