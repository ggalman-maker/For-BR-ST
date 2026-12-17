// 네이버 로그인 → Supabase 세션 연결
// Supabase는 카카오·구글은 기본 지원하지만 네이버는 지원하지 않아서 이 함수가 중간에서 처리합니다.
// 1) 앱이 네이버에서 받은 code를 보내면
// 2) 네이버 토큰·프로필을 확인하고
// 3) 네이버 고유 ID로 회원을 찾거나 만들고
// 4) 1회용 로그인 토큰(token_hash)을 돌려줍니다. 앱은 verifyOtp로 로그인합니다.
//
// 배포: supabase functions deploy naver-auth --no-verify-jwt
// 비밀값: supabase secrets set NAVER_CLIENT_ID=... NAVER_CLIENT_SECRET=... APP_ORIGIN=https://내도메인
import { createClient } from 'npm:@supabase/supabase-js@2'

const ORIGIN = Deno.env.get('APP_ORIGIN') ?? '*'
const cors = {
  'Access-Control-Allow-Origin': ORIGIN,
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'method' }, 405)

  try {
    const { code, state } = await req.json()
    if (typeof code !== 'string' || typeof state !== 'string') return json({ error: '잘못된 요청' }, 400)

    // 1. code → 네이버 접근 토큰
    const tokenUrl = new URL('https://nid.naver.com/oauth2.0/token')
    tokenUrl.search = new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: Deno.env.get('NAVER_CLIENT_ID')!,
      client_secret: Deno.env.get('NAVER_CLIENT_SECRET')!,
      code,
      state,
    }).toString()
    const tok = await (await fetch(tokenUrl)).json()
    if (!tok.access_token) return json({ error: '네이버 인증에 실패했습니다' }, 401)

    // 2. 네이버 프로필
    const me = await (await fetch('https://openapi.naver.com/v1/nid/me', {
      headers: { Authorization: `Bearer ${tok.access_token}` },
    })).json()
    const p = me?.response
    if (!p?.id) return json({ error: '네이버 프로필을 읽지 못했습니다' }, 401)

    // 3. 네이버 고유 ID로 계정을 만듭니다. 실제 이메일이 같은 다른 계정에 잘못 들어가지 않도록
    //    로그인용 주소는 네이버 ID로 만든 내부 주소를 씁니다(메일은 보내지 않습니다).
    const loginEmail = `naver_${String(p.id).replace(/[^A-Za-z0-9_-]/g, '')}@naver-login.invalid`
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
      auth: { persistSession: false },
    })
    const { error: createErr } = await admin.auth.admin.createUser({
      email: loginEmail,
      email_confirm: true,
      user_metadata: { name: p.name || p.nickname || '성도', contact_email: p.email ?? null, naver_id: p.id },
      app_metadata: { provider: 'naver', providers: ['naver'] },
    })
    if (createErr && !/already|registered|exists/i.test(createErr.message)) throw createErr

    // 4. 1회용 로그인 토큰 발급
    const { data, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email: loginEmail })
    if (error) throw error
    return json({ token_hash: data.properties.hashed_token })
  } catch (e) {
    console.error(e)
    return json({ error: '네이버 로그인 처리 중 오류가 났습니다' }, 500)
  }
})
