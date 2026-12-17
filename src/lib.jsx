import { createClient } from '@supabase/supabase-js'

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY,
  { auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true } }
)

const W = '일월화수목금토'
const pad = (n) => String(n).padStart(2, '0')
export const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }
export const pd = (s) => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1) }
export const dayName = (s) => W[pd(s).getDay()]
export const fmtDate = (s) => { const d = pd(s); return `${d.getMonth() + 1}월 ${d.getDate()}일 (${W[d.getDay()]})` }
export const fmtTime = (t) => (t ? String(t).slice(0, 5) : '')
export const isHttps = (u) => /^https:\/\//i.test(String(u || ''))
export const COUPANG_NOTICE = '이 앱의 추천 링크는 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.'

// 공지 본문 속 https 주소를 링크로 바꿉니다 (텍스트는 React가 이스케이프).
export function Linkify({ text }) {
  const parts = String(text || '').split(/(https:\/\/[^\s]+)/g)
  return parts.map((p, i) => (isHttps(p) ? <a key={i} href={p} target="_blank" rel="noopener noreferrer">{p}</a> : p))
}
