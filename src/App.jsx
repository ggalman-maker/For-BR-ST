import { useCallback, useEffect, useState } from 'react'
import { supabase, todayStr, pd, dayName, fmtDate, fmtTime, isHttps, Linkify, COUPANG_NOTICE } from './lib.jsx'
import Login, { WindowArt } from './Login.jsx'
import Admin from './Admin.jsx'

const TABS = [
  ['home', '홈', 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z'],
  ['news', '소식', 'M4 5h16v14H4zM8 9h8M8 13h8M8 17h5'],
  ['events', '일정', 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5'],
  ['word', '말씀', 'M12 6c-2-1.5-5-2-8-1.5V19c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V4.5c-3-.5-6 0-8 1.5zM12 6v14.5'],
  ['shop', '추천', 'M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2'],
]
const VIEWS = [...TABS.map((t) => t[0]), 'me', 'admin']
const viewFromHash = () => { const v = location.hash.slice(1); return VIEWS.includes(v) ? v : 'home' }

export default function App() {
  const [session, setSession] = useState(undefined)
  const [loginMsg, setLoginMsg] = useState('')
  const [pub, setPub] = useState({ church: null, meetings: [] })

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session ?? null))
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_e, s) => setSession(s ?? null))
    return () => subscription.unsubscribe()
  }, [])

  // 로그인 전에도 보이는 교회 정보·주간 집회
  const loadPublic = useCallback(async () => {
    const [c, m] = await Promise.all([
      supabase.from('church').select('*').maybeSingle(),
      supabase.from('meetings').select('*').order('sort'),
    ])
    setPub({ church: c.data, meetings: m.data || [] })
  }, [])
  useEffect(() => { loadPublic() }, [loadPublic])

  // 네이버 로그인 마무리 (naver-callback.html이 남긴 값)
  useEffect(() => {
    const raw = sessionStorage.getItem('naver_cb')
    if (!raw) return
    sessionStorage.removeItem('naver_cb')
    const expected = sessionStorage.getItem('naver_state')
    sessionStorage.removeItem('naver_state')
    const { code, state, error } = JSON.parse(raw)
    if (error || !code || !expected || state !== expected) { setLoginMsg('네이버 로그인이 취소되었거나 확인에 실패했습니다.'); return }
    setLoginMsg('네이버 로그인 중입니다…')
    ;(async () => {
      const { data, error: fnErr } = await supabase.functions.invoke('naver-auth', { body: { code, state } })
      if (fnErr || !data?.token_hash) { setLoginMsg('네이버 로그인에 실패했습니다. 다시 시도해 주세요.'); return }
      const { error: vErr } = await supabase.auth.verifyOtp({ token_hash: data.token_hash, type: 'email' })
      setLoginMsg(vErr ? '네이버 로그인에 실패했습니다. 다시 시도해 주세요.' : '')
    })()
  }, [])

  if (session === undefined) return <div className="splash"><WindowArt size={72} /></div>
  if (!session) return <Login church={pub.church} meetings={pub.meetings} message={loginMsg} />
  return <Main session={session} pub={pub} reloadPublic={loadPublic} />
}

function Main({ session, pub, reloadPublic }) {
  const [view, setView] = useState(viewFromHash)
  const [d, setD] = useState({ profile: null, bulletins: [], news: [], events: [], shop: [], loading: true, error: '' })
  const [toast, setToast] = useState('')

  useEffect(() => {
    const on = () => { setView(viewFromHash()); window.scrollTo(0, 0) }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])

  const load = useCallback(async () => {
    const since = new Date(); since.setDate(since.getDate() - 90)
    const sinceStr = `${since.getFullYear()}-${String(since.getMonth() + 1).padStart(2, '0')}-${String(since.getDate()).padStart(2, '0')}`
    const [p, b, n, e, s] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', session.user.id).maybeSingle(),
      supabase.from('bulletins').select('*').order('date', { ascending: false }).limit(12),
      supabase.from('announcements').select('*').order('created_at', { ascending: false }).limit(60),
      supabase.from('events').select('*').gte('date', sinceStr).order('date').order('time', { nullsFirst: true }),
      supabase.from('shop_links').select('*').order('created_at', { ascending: false }),
    ])
    const err = [p, b, n, e, s].find((r) => r.error)
    setD({
      profile: p.data, bulletins: b.data || [], events: e.data || [], shop: s.data || [],
      news: sortNews(n.data || [], b.data?.[0]?.id),
      loading: false, error: err ? '내용을 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.' : '',
    })
  }, [session.user.id])
  useEffect(() => { load() }, [load])

  const say = (m) => { setToast(m); clearTimeout(say.t); say.t = setTimeout(() => setToast(''), 2600) }
  const reloadAll = () => { load(); reloadPublic() }
  const isAdmin = d.profile?.role === 'admin'
  const latest = d.bulletins[0]
  const verse = latest?.verses?.[0]
  const today = todayStr()
  const upcoming = d.events.filter((e) => (e.end_date || e.date) >= today)
  const past = d.events.filter((e) => (e.end_date || e.date) < today).reverse()

  const del = async (table, id) => {
    const { error } = await supabase.from(table).delete().eq('id', id)
    say(error ? '삭제하지 못했습니다' : '삭제했습니다'); if (!error) reloadAll()
  }
  const Del = ({ table, id }) => (isAdmin ? <DelButton onConfirm={() => del(table, id)} /> : null)

  return (
    <>
      <header className="app">
        <div className="wrap">
          <div className="top">
            <h1>{pub.church?.name || '우리 교회'}</h1>
            {isAdmin && <a className="pill" href="#admin">관리</a>}
            <a className="pill" href="#me">내 정보</a>
          </div>
          {view === 'home' && (
            <div className="hero">
              <div>
                <small>{latest ? `이번 주 말씀 · 제${latest.issue ?? ''}호` : '이번 주 말씀'}</small>
                <blockquote>{verse?.text || '이번 주 말씀이 아직 올라오지 않았습니다'}</blockquote>
                {verse && <cite>{verse.ref}</cite>}
                <div className="acts">
                  {verse && <CopyButton text={`${verse.text}\n— ${verse.ref}`} onDone={say} />}
                  <a href="#word">말씀 전체 보기</a>
                </div>
              </div>
              <WindowArt size={108} />
            </div>
          )}
        </div>
      </header>

      <main className="wrap">
        {d.error && <div className="bar">{d.error}</div>}

        {view === 'home' && (
          <section>
            <h2>다가오는 일정 <a href="#events">전체 보기</a></h2>
            {list(d.loading, upcoming.slice(0, 3), (e) => <EventRow key={e.id} e={e} />, '다가오는 일정이 없습니다.')}
            <h2>교회 소식 <a href="#news">전체 보기</a></h2>
            {list(d.loading, d.news.slice(0, 4), (n) => <NewsRow key={n.id} n={n} />, '아직 올라온 소식이 없습니다.')}
            <h2>주간 집회 <a href="#events">전체 보기</a></h2>
            {list(false, pub.meetings.slice(0, 5), (m) => <MeetRow key={m.id} m={m} />, '등록된 주간 집회가 없습니다.')}
            {d.shop.length > 0 && <>
              <h2>추천 상품 <a href="#shop">전체 보기</a></h2>
              <div className="grid">{d.shop.slice(0, 2).map((s) => <ShopCard key={s.id} s={s} />)}</div>
              <p className="disc">{COUPANG_NOTICE}</p>
            </>}
            <Contact c={pub.church} />
          </section>
        )}

        {view === 'news' && (
          <section>
            <h2>교회 소식</h2>
            {list(d.loading, d.news, (n) => <NewsRow key={n.id} n={n} full extra={<Del table="announcements" id={n.id} />} />, '아직 올라온 소식이 없습니다.')}
          </section>
        )}

        {view === 'events' && (
          <section>
            <h2>주요 일정</h2>
            {d.loading ? <Empty>불러오는 중입니다</Empty> : upcoming.length ? groupByMonth(upcoming).map(([m, es]) => (
              <div key={m}><div className="mon">{m}</div>{es.map((e) => <EventRow key={e.id} e={e} extra={<Del table="events" id={e.id} />} />)}</div>
            )) : <Empty>다가오는 일정이 없습니다.</Empty>}
            {past.length > 0 && <details><summary>지난 일정 {past.length}개</summary>{past.map((e) => <EventRow key={e.id} e={e} extra={<Del table="events" id={e.id} />} />)}</details>}
            <h2>주간 집회</h2>
            {list(false, pub.meetings, (m) => <MeetRow key={m.id} m={m} extra={<Del table="meetings" id={m.id} />} />, '등록된 주간 집회가 없습니다.')}
          </section>
        )}

        {view === 'word' && (
          <section>
            {d.loading ? <Empty>불러오는 중입니다</Empty> : !latest ? <Empty>아직 올라온 주보가 없습니다.</Empty> : <>
              <Bulletin b={latest} extra={<Del table="bulletins" id={latest.id} />} />
              {d.bulletins.length > 1 && <h2>지난 주보</h2>}
              {d.bulletins.slice(1).map((b) => (
                <details key={b.id} className="old"><summary>제{b.issue ?? ''}호 · {fmtDate(b.date)} · {b.message_title}</summary><Bulletin b={b} compact extra={<Del table="bulletins" id={b.id} />} /></details>
              ))}
            </>}
          </section>
        )}

        {view === 'shop' && (
          <section>
            <h2>추천 상품</h2>
            <p className="disc">{COUPANG_NOTICE}</p>
            {d.shop.length ? <div className="grid">{d.shop.map((s) => <ShopCard key={s.id} s={s} extra={<Del table="shop_links" id={s.id} />} />)}</div> : <Empty>등록된 추천 상품이 없습니다.</Empty>}
          </section>
        )}

        {view === 'me' && <Me session={session} profile={d.profile} onSaved={() => { load(); say('저장했습니다') }} />}
        {view === 'admin' && (isAdmin ? <Admin church={pub.church} onChange={reloadAll} say={say} /> : <Empty>관리자만 볼 수 있습니다.</Empty>)}
      </main>

      <nav className="tabs" aria-label="메뉴"><div className="wrap">
        {TABS.map(([id, label, path]) => (
          <a key={id} href={`#${id}`} className={view === id ? 'on' : ''} aria-current={view === id ? 'page' : undefined}>
            <svg viewBox="0 0 24 24"><path d={path} /></svg>{label}
          </a>
        ))}
      </div></nav>
      <div className={`toast ${toast ? 'on' : ''}`} role="status">{toast}</div>
    </>
  )
}

// 이번 주 주보 공지를 위로, 그 안에서 고정 → 정렬 순서
function sortNews(rows, latestId) {
  return [...rows].sort((a, b) =>
    (b.pinned - a.pinned) ||
    ((b.bulletin_id === latestId) - (a.bulletin_id === latestId)) ||
    ((a.bulletin_id === b.bulletin_id) ? a.sort - b.sort : 0) ||
    (new Date(b.created_at) - new Date(a.created_at)))
}
function groupByMonth(events) {
  const out = []
  for (const e of events) {
    const d = pd(e.date); const k = `${d.getFullYear()}년 ${d.getMonth() + 1}월`
    if (!out.length || out[out.length - 1][0] !== k) out.push([k, []])
    out[out.length - 1][1].push(e)
  }
  return out
}
const list = (loading, rows, render, emptyMsg) => loading ? <Empty>불러오는 중입니다</Empty> : rows.length ? rows.map(render) : <Empty>{emptyMsg}</Empty>
const Empty = ({ children }) => <div className="empty">{children}</div>

function EventRow({ e, extra }) {
  const d = pd(e.date)
  const range = e.end_date && e.end_date !== e.date ? ` ~ ${fmtDate(e.end_date)}` : ''
  return (
    <div className="ev">
      <div className="d"><b>{d.getDate()}</b><span>{dayName(e.date)}요일</span></div>
      <div><h3>{e.title}</h3><p>{fmtDate(e.date)}{range}{e.time ? ` · ${fmtTime(e.time)}` : ''}{e.place ? ` · ${e.place}` : ''}</p></div>
      {extra}
    </div>
  )
}
function NewsRow({ n, full, extra }) {
  return (
    <div className="nw">
      <h3>{n.pinned && <span className="pin">고정</span>}{n.title}</h3>
      {full ? n.body && <div className="b"><Linkify text={n.body} /></div> : n.body && <p className="clip">{n.body.split('\n')[0]}</p>}
      {extra}
    </div>
  )
}
const MeetRow = ({ m, extra }) => <div className="mt"><b>{m.name}</b><span>{m.when_text}</span><span>{m.place}</span>{extra}</div>
function ShopCard({ s, extra }) {
  if (!isHttps(s.url)) return null
  return (
    <div className="spw">
      <a className="sp" href={s.url} target="_blank" rel="sponsored noopener noreferrer">
        <span className="ic">{String(s.title).slice(0, 1)}</span>
        {s.category && <span className="c">{s.category}</span>}
        <h3>{s.title}</h3>{s.note && <p>{s.note}</p>}
        <span className="go">쿠팡에서 보기</span>
      </a>{extra}
    </div>
  )
}
function Bulletin({ b, compact, extra }) {
  return (
    <div className="bul">
      {!compact && <p className="note">청주교회 소식 제{b.issue ?? ''}호 · {fmtDate(b.date)}</p>}
      {!compact && <h2 className="mtitle">{b.message_title}</h2>}
      {(b.verses || []).map((v, i) => <div className="vs" key={i}><q>{v.text}</q><cite>{v.ref}</cite></div>)}
      {b.outline && <div className="outline">{b.outline}</div>}
      {extra}
    </div>
  )
}
function Contact({ c }) {
  if (!c?.address && !c?.tel) return null
  return <div className="ct"><b>{c.name}</b>{c.address}<br />{c.tel && <>전화 <a href={`tel:${c.tel.replace(/[^0-9]/g, '')}`}>{c.tel}</a><br /></>}{c.email}</div>
}
function CopyButton({ text, onDone }) {
  return <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(text); onDone('말씀을 복사했습니다') } catch { onDone('복사하지 못했습니다') } }}>말씀 복사</button>
}
function DelButton({ onConfirm }) {
  const [armed, setArmed] = useState(false)
  useEffect(() => { if (!armed) return; const t = setTimeout(() => setArmed(false), 3000); return () => clearTimeout(t) }, [armed])
  return <button type="button" className="del" onClick={(e) => { e.preventDefault(); armed ? onConfirm() : setArmed(true) }}>{armed ? '한 번 더 누르면 삭제' : '삭제'}</button>
}

function Me({ session, profile, onSaved }) {
  const [name, setName] = useState(profile?.name || '')
  useEffect(() => { setName(profile?.name || '') }, [profile?.name])
  const provider = { kakao: '카카오', naver: '네이버', google: 'Google' }[profile?.provider || session.user.app_metadata?.provider] || '소셜'
  const save = async (e) => {
    e.preventDefault()
    const { error } = await supabase.from('profiles').update({ name: name.trim() || '성도' }).eq('id', session.user.id)
    if (!error) onSaved()
  }
  return (
    <section>
      <h2>내 정보</h2>
      <form className="card" onSubmit={save}>
        <label>이름<input id="me-name" value={name} maxLength={20} onChange={(e) => setName(e.target.value)} /></label>
        <p className="note">{provider} 계정으로 로그인했습니다{profile?.role === 'admin' ? ' · 관리자' : ''}</p>
        <button className="btn">이름 저장</button>
      </form>
      <button type="button" className="btn ghost" onClick={() => supabase.auth.signOut()}>로그아웃</button>
    </section>
  )
}
