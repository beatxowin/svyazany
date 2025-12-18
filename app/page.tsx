// app/page.tsx
import { redirect } from 'next/navigation'
import { supabaseServer } from './lib/supabase-server'

export default async function Home() {
  const supabase = await supabaseServer()
  const { data } = await supabase.auth.getSession()

  redirect(data.session ? '/chats' : '/login')
}
