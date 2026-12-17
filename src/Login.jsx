import { useState } from 'react'
import { supabase } from './lib.jsx'

export default function Login({ church, meetings, message }) {
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')

  const oauth = async (provider) => {
    setBusy(provider); setErr('')
    const { error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo: window.location.origin } })
    if (error) { setErr('로그인을 시작하지 못했습니다. 잠시 후 다시 시도해 주세요.'); setBusy('') }
  }

  const naver = () => {
    const id = import.meta.env.VITE_NAVER_CLIENT_ID
    if (!id) { setErr('네이버 로그인이 아직 설정되지 않았습니다.'); return }
    const state = crypto.randomUUID()
    sessionStorage.setItem('naver_state', state)
    const u = new URL('https://nid.naver.com/oauth2.0/authorize')
    u.search = new URLSearchParams({
      response_type: 'code', client_id: id, state,
      redirect_uri: `${window.location.origin}/naver-callback.html`,
    }).toString()
    window.location.href = u.toString()
  }

  return (
    <div className="login">
      <header className="lhead">
        <WindowArt />
        <h1>{church?.name || '우리 교회'}</h1>
        <p>교회 소식과 일정, 말씀을 함께 나눕니다</p>
      </header>
      <div className="lbody">
        <button className="sns kakao" onClick={() => oauth('kakao')} disabled={!!busy}>
          <KakaoMark /> {busy === 'kakao' ? '연결 중…' : '카카오로 시작하기'}
        </button>
        <button className="sns naver" onClick={naver} disabled={!!busy}>
          <span className="nmark">N</span> 네이버로 시작하기
        </button>
        <button className="sns google" onClick={() => oauth('google')} disabled={!!busy}>
          <GoogleMark /> {busy === 'google' ? '연결 중…' : 'Google로 시작하기'}
        </button>
        {(err || message) && <p className="lerr" role="alert">{err || message}</p>}
        <p className="note">처음 로그인하면 자동으로 회원가입됩니다. 이름 외의 정보는 교회 앱 이용에만 씁니다.</p>

        {meetings.length > 0 && (
          <>
            <h2>주간 집회</h2>
            {meetings.map((m) => (
              <div className="mt" key={m.id}><b>{m.name}</b><span>{m.when_text}</span><span>{m.place}</span></div>
            ))}
          </>
        )}
        {church?.address && (
          <div className="ct"><b>{church.name}</b>{church.address}<br />{church.tel && <>전화 {church.tel}<br /></>}{church.email}</div>
        )}
      </div>
    </div>
  )
}

export function WindowArt({ size = 96 }) {
  return (
    <svg viewBox="0 0 120 170" width={size} aria-hidden="true">
      <path d="M6 170V62a54 54 0 0 1 108 0v108z" fill="#2a0a13" />
      <path d="M14 166V63a46 46 0 0 1 92 0v103z" fill="#f5d58a" />
      <path d="M18 162V64a42 42 0 0 1 40-42v140z" fill="#8fd0ef" />
      <path d="M62 22a42 42 0 0 1 40 42v98H62z" fill="#e79bb0" />
      <path d="M18 104h84v6H18zM18 136h84v5H18z" fill="#2a0a13" />
      <circle cx="60" cy="66" r="20" fill="#2a0a13" /><circle cx="60" cy="66" r="15" fill="#fbe7a6" />
      <path d="M60 51v30M45 66h30" stroke="#b4234a" strokeWidth="4" />
      <path d="M18 112h40v24H18z" fill="#bfe6f7" /><path d="M62 112h40v24H62z" fill="#f3c1cf" />
    </svg>
  )
}
const KakaoMark = () => (
  <svg viewBox="0 0 24 24" width="20" aria-hidden="true"><path fill="#000" d="M12 3C6.5 3 2 6.6 2 11c0 2.8 1.9 5.3 4.7 6.7l-1 3.6c-.1.3.3.6.6.4l4.2-2.8c.5.1 1 .1 1.5.1 5.5 0 10-3.6 10-8S17.5 3 12 3z" /></svg>
)
const GoogleMark = () => (
  <svg viewBox="0 0 48 48" width="20" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.9 6.1C12.5 13.6 17.8 9.5 24 9.5z"/><path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.7c4.3-4 6.9-9.9 6.9-17.1z"/><path fill="#FBBC05" d="M10.5 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C1 16.6 0 20.2 0 24s1 7.4 2.7 10.7l7.8-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.7c-2.1 1.4-4.8 2.3-8.5 2.3-6.2 0-11.5-4.1-13.4-9.8l-7.9 6.1C6.6 42.6 14.6 48 24 48z"/></svg>
)
