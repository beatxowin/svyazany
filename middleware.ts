// middleware.ts
import { NextResponse, type NextRequest } from 'next/server'
import { createServerClient } from '@supabase/ssr'

export async function middleware(req: NextRequest) {
  let res = NextResponse.next()

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        get(name: string) {
          return req.cookies.get(name)?.value
        },
        set(name: string, value: string, options: any) {
          res.cookies.set({ name, value, ...options })
        },
        remove(name: string, options: any) {
          res.cookies.set({ name, value: '', ...options, maxAge: 0 })
        },
      },
    }
  )

  // важно: это обновляет/валидирует сессию через cookies
  const { data } = await supabase.auth.getSession()
  const session = data.session

  const path = req.nextUrl.pathname

  const isAuthPage = path === '/login' || path === '/register'
  const isProtected =
    path === '/chats' ||
    path.startsWith('/chats/') ||
    path === '/me' ||
    path.startsWith('/me/')

  // если залогинен — не пускаем на login/register
  if (session && isAuthPage) {
    const url = req.nextUrl.clone()
    url.pathname = '/chats'
    return NextResponse.redirect(url)
  }

  // если НЕ залогинен — не пускаем в защищённые
  if (!session && isProtected) {
    const url = req.nextUrl.clone()
    url.pathname = '/login'
    return NextResponse.redirect(url)
  }

  return res
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|api).*)',
  ],
}
