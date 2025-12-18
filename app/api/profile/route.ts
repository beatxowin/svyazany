import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

export async function POST(req: Request) {
  // 1) берём токен из Authorization
  const authHeader =
    req.headers.get('authorization') || req.headers.get('Authorization') || ''
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null
  if (!token) return NextResponse.json({ error: 'No token' }, { status: 401 })

  // 2) ВАЖНО: создаём supabase client, который будет выполнять запросы В БАЗУ с этим токеном
  // тогда RLS видит auth.uid() и политика insert/update начинает работать
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      global: {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
    }
  )

  const body = await req.json()

  // 3) получаем юзера из токена (проверка что токен живой)
  const { data: userData, error: userErr } = await supabase.auth.getUser()
  if (userErr || !userData.user) {
    return NextResponse.json({ error: 'Not authorized' }, { status: 401 })
  }

  const payload = {
    id: userData.user.id,
    username: body.username,
    display_name: body.display_name ?? null,
    avatar_url: body.avatar_url ?? null,
  }

  // 4) upsert профиля (с RLS-контекстом юзера)
  const { error } = await supabase.from('profiles').upsert(payload)
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })

  return NextResponse.json({ ok: true })
}
