import { useEffect, useState } from 'react'
import { supabase, todayStr, isHttps } from './lib.jsx'

// 관리자 화면: 매주 주보를 한 번에 올리고, 일정·집회·추천 링크·회원 역할을 관리합니다.
export default function Admin({ church, onChange, say }) {
  return (
    <section>
      <h2>관리</h2>
      <WeeklyForm onChange={onChange} say={say} />
      <EventForm onChange={onChange} say={say} />
      <MeetingForm onChange={onChange} say={say} />
      <ShopForm onChange={onChange} say={say} />
      <ChurchForm church={church} onChange={onChange} say={say} />
      <Members say={say} />
    </section>
  )
}

// "제목\n내용" 덩어리를 빈 줄로 나눕니다. 제목 앞에 [고정]을 붙이면 맨 위에 고정됩니다.
export function parseAnnouncements(text) {
  return text.split(/\n\s*\n/).map((blk) => blk.trim()).filter(Boolean).map((blk, i) => {
    const [first, ...rest] = blk.split('\n')
    const pinned = /^\[고정\]/.test(first)
    return { title: first.replace(/^\[고정\]\s*/, '').replace(/^\d+\.\s*/, '').trim(), body: rest.join('\n').trim() || null, pinned, sort: i }
  })
}
// "롬 8:28 | 본문"
export function parseVerses(text) {
  return text.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
    const i = l.indexOf('|')
    return i < 0 ? { ref: '', text: l } : { ref: l.slice(0, i).trim(), text: l.slice(i + 1).trim() }
  })
}
// "2026-12-20 | 19:30 | 어린이 잔치 | 집회소"  (시간·장소는 비워도 됩니다)
export function parseEvents(text) {
  return text.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
    const [date, time, title, place] = l.split('|').map((x) => (x || '').trim())
    return { date, time: time || null, title, place: place || null }
  }).filter((e) => /^\d{4}-\d{2}-\d{2}$/.test(e.date) && e.title)
}

const useForm = (init) => {
  const [f, setF] = useState(init)
  const bind = (k) => ({ value: f[k], onChange: (e) => setF({ ...f, [k]: e.target.value }) })
  return [f, setF, bind]
}

function WeeklyForm({ onChange, say }) {
  const blank = { issue: '', date: todayStr(), title: '', verses: '', outline: '', news: '', events: '' }
  const [f, setF, bind] = useForm(blank)
  const [busy, setBusy] = useState(false)
  const submit = async (e) => {
    e.preventDefault(); setBusy(true)
    const verses = parseVerses(f.verses)
    const { data: b, error } = await supabase.from('bulletins').insert({
      issue: f.issue ? Number(f.issue) : null, date: f.date, message_title: f.title.trim(), verses, outline: f.outline.trim() || null,
    }).select().single()
    let err = error
    if (!err) {
      const news = parseAnnouncements(f.news).map((a) => ({ ...a, bulletin_id: b.id }))
      if (news.length) err = (await supabase.from('announcements').insert(news)).error
      const evs = parseEvents(f.events)
      if (!err && evs.length) err = (await supabase.from('events').insert(evs)).error
    }
    setBusy(false)
    if (err) { say('저장하지 못했습니다'); return }
    setF(blank); say('이번 주 주보를 올렸습니다'); onChange()
  }
  return (
    <form className="card" onSubmit={submit}>
      <b>이번 주 주보 올리기</b>
      <div className="row2">
        <label>호수<input id="w-issue" type="number" inputMode="numeric" placeholder="51" {...bind('issue')} /></label>
        <label>날짜<input id="w-date" type="date" required {...bind('date')} /></label>
      </div>
      <label>메시지 제목<input id="w-title" required placeholder="메시지 8 …" {...bind('title')} /></label>
      <label>본문 구절 (한 줄에 하나: 구절 | 본문)<textarea id="w-verses" rows={4} placeholder="롬 8:28 | 또한 우리는 …" {...bind('verses')} /></label>
      <label>메시지 개요<textarea id="w-outline" rows={6} placeholder="Ⅰ. …" {...bind('outline')} /></label>
      <label>알려드립니다 (빈 줄로 구분, 첫 줄은 제목, 고정하려면 [고정])<textarea id="w-news" rows={8} placeholder={'청주교회 어린이 잔치\n일시: 12.20(주일)\n장소: 집회소\n\n수요사역 집회\n매주 수요일 10:00 집회소'} {...bind('news')} /></label>
      <label>새 일정 (한 줄에 하나: 날짜 | 시간 | 제목 | 장소)<textarea id="w-events" rows={4} placeholder="2026-12-20 | | 어린이 잔치 | 집회소" {...bind('events')} /></label>
      <button className="btn" disabled={busy}>{busy ? '올리는 중…' : '주보 올리기'}</button>
    </form>
  )
}

function EventForm({ onChange, say }) {
  const blank = { date: '', end_date: '', time: '', title: '', place: '' }
  const [f, setF, bind] = useForm(blank)
  const submit = async (e) => {
    e.preventDefault()
    const { error } = await supabase.from('events').insert({ date: f.date, end_date: f.end_date || null, time: f.time || null, title: f.title.trim(), place: f.place.trim() || null })
    if (error) return say('저장하지 못했습니다')
    setF(blank); say('일정을 추가했습니다'); onChange()
  }
  return (
    <form className="card" onSubmit={submit}>
      <b>일정 하나 추가</b>
      <div className="row2">
        <label>시작일<input id="e-date" type="date" required {...bind('date')} /></label>
        <label>종료일 (선택)<input id="e-end" type="date" {...bind('end_date')} /></label>
      </div>
      <div className="row2">
        <label>시간<input id="e-time" type="time" {...bind('time')} /></label>
        <label>장소<input id="e-place" {...bind('place')} /></label>
      </div>
      <label>일정 이름<input id="e-title" required {...bind('title')} /></label>
      <button className="btn">추가</button>
    </form>
  )
}

function MeetingForm({ onChange, say }) {
  const blank = { name: '', when_text: '', place: '', sort: '10' }
  const [f, setF, bind] = useForm(blank)
  const submit = async (e) => {
    e.preventDefault()
    const { error } = await supabase.from('meetings').insert({ name: f.name.trim(), when_text: f.when_text.trim(), place: f.place.trim() || null, sort: Number(f.sort) || 10 })
    if (error) return say('저장하지 못했습니다')
    setF(blank); say('주간 집회를 추가했습니다'); onChange()
  }
  return (
    <form className="card" onSubmit={submit}>
      <b>주간 집회 추가</b>
      <label>집회 이름<input id="m-name" required {...bind('name')} /></label>
      <div className="row2">
        <label>요일·시간<input id="m-when" required placeholder="화 20:00" {...bind('when_text')} /></label>
        <label>장소<input id="m-place" {...bind('place')} /></label>
      </div>
      <label>순서 (작을수록 위)<input id="m-sort" type="number" inputMode="numeric" {...bind('sort')} /></label>
      <button className="btn">추가</button>
    </form>
  )
}

function ShopForm({ onChange, say }) {
  const blank = { title: '', url: '', category: '성경·도서', note: '' }
  const [f, setF, bind] = useForm(blank)
  const submit = async (e) => {
    e.preventDefault()
    if (!isHttps(f.url)) return say('https:// 로 시작하는 링크를 넣어 주세요')
    const { error } = await supabase.from('shop_links').insert({ title: f.title.trim(), url: f.url.trim(), category: f.category, note: f.note.trim() || null })
    if (error) return say('저장하지 못했습니다')
    setF(blank); say('추천 링크를 추가했습니다'); onChange()
  }
  return (
    <form className="card" onSubmit={submit}>
      <b>쿠팡 파트너스 링크 추가</b>
      <label>상품 이름<input id="s-title" required {...bind('title')} /></label>
      <label>파트너스 링크<input id="s-url" type="url" required placeholder="https://link.coupang.com/a/..." {...bind('url')} /></label>
      <div className="row2">
        <label>분류<select id="s-cat" {...bind('category')}>{['성경·도서', '찬양·음반', '교회 용품', '선물', '생활'].map((c) => <option key={c}>{c}</option>)}</select></label>
        <label>한 줄 소개<input id="s-note" {...bind('note')} /></label>
      </div>
      <button className="btn">추가</button>
    </form>
  )
}

function ChurchForm({ church, onChange, say }) {
  const [f, setF, bind] = useForm({ name: '', address: '', tel: '', email: '' })
  useEffect(() => { if (church) setF({ name: church.name || '', address: church.address || '', tel: church.tel || '', email: church.email || '' }) }, [church]) // eslint-disable-line
  const submit = async (e) => {
    e.preventDefault()
    const { error } = await supabase.from('church').upsert({ id: 1, ...f })
    if (error) return say('저장하지 못했습니다')
    say('교회 정보를 저장했습니다'); onChange()
  }
  return (
    <form className="card" onSubmit={submit}>
      <b>교회 정보</b>
      <label>이름<input id="c-name" required {...bind('name')} /></label>
      <label>주소<input id="c-addr" {...bind('address')} /></label>
      <div className="row2">
        <label>전화<input id="c-tel" {...bind('tel')} /></label>
        <label>이메일<input id="c-mail" {...bind('email')} /></label>
      </div>
      <button className="btn">저장</button>
    </form>
  )
}

function Members({ say }) {
  const [rows, setRows] = useState([])
  const [q, setQ] = useState('')
  const load = async () => {
    const { data } = await supabase.from('profiles').select('*').order('created_at', { ascending: false })
    setRows(data || [])
  }
  useEffect(() => { load() }, [])
  const setRole = async (id, role) => {
    const { error } = await supabase.rpc('set_member_role', { target: id, new_role: role })
    say(error ? '바꾸지 못했습니다' : '역할을 바꿨습니다'); load()
  }
  const shown = rows.filter((r) => !q || r.name.includes(q))
  const P = { kakao: '카카오', naver: '네이버', google: 'Google' }
  return (
    <div className="card">
      <b>회원 {rows.length}명</b>
      <label>이름 검색<input id="mem-q" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      {shown.map((r) => (
        <div className="mem" key={r.id}>
          <span><b>{r.name}</b> <small>{P[r.provider] || r.provider || ''}</small></span>
          <button type="button" className={r.role === 'admin' ? 'btn' : 'btn ghost'} onClick={() => setRole(r.id, r.role === 'admin' ? 'member' : 'admin')}>
            {r.role === 'admin' ? '관리자' : '회원'}
          </button>
        </div>
      ))}
    </div>
  )
}
