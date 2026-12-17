# 청주교회 앱 (For-BR-ST)

성도들이 휴대폰 홈 화면에 설치해서 쓰는 교회 앱(PWA)입니다.

- **로그인**: 카카오, 네이버, Google 계정으로 로그인하면 자동으로 회원가입됩니다.
- **홈**: 이번 주 말씀, 다가오는 일정, 교회 소식, 주간 집회, 교회 연락처를 보여 줍니다.
- **소식**: 주보의 "알려드립니다"를 보여 줍니다. 본문 속 링크는 누를 수 있습니다.
- **일정**: 월별로 묶어 보여 주고, 아래에 주간 집회 안내가 있습니다.
- **말씀**: 이번 주 메시지 제목, 본문 구절, 개요를 보여 주고, 지난 주보도 볼 수 있습니다.
- **추천**: 쿠팡 파트너스 링크를 고지 문구와 함께 보여 줍니다.
- **관리**(관리자만): 매주 주보를 한 번에 올리고, 일정·집회·추천 링크·교회 정보와 회원 역할을 관리합니다.

제50호(2026.12.13.) 주보 내용이 `supabase/seed.sql`에 들어 있습니다.

## 구성

| 부분 | 쓰는 것 | 비용 |
|---|---|---|
| 앱 화면 | React + Vite, PWA | 무료 |
| 데이터·로그인 | Supabase (Postgres + Auth) | 무료 요금제로 시작 |
| 네이버 로그인 연결 | Supabase Edge Function `naver-auth` | 무료 요금제에 포함 |
| 앱 주소 | Vercel 또는 Netlify | 무료 |

Supabase는 카카오와 Google 로그인을 기본으로 지원합니다. 네이버는 지원하지 않아서 `supabase/functions/naver-auth`가 중간에서 처리합니다.

---

## 설치 순서

### 1. Supabase 프로젝트 만들기

1. https://supabase.com 에서 새 프로젝트를 만듭니다. 지역은 Seoul(ap-northeast-2)을 고르세요.
2. **SQL Editor**에서 `supabase/migrations/20261217000000_init.sql`을 붙여 넣고 실행합니다.
3. 이어서 `supabase/seed.sql`을 실행합니다. 이번 주 주보 내용이 들어갑니다.
4. **Settings → API**에서 `Project URL`과 `anon public` 키를 복사해 둡니다.

### 2. 앱 주소 정하기 (먼저 배포)

1. 이 폴더를 GitHub 저장소에 올립니다.
2. https://vercel.com 에서 저장소를 가져오고 환경 변수를 넣습니다.
   - `VITE_SUPABASE_URL` = 위 Project URL
   - `VITE_SUPABASE_ANON_KEY` = 위 anon 키
   - `VITE_NAVER_CLIENT_ID` = 4단계에서 받는 값 (나중에 넣고 다시 배포해도 됩니다)
3. 배포가 끝나면 앱 주소가 생깁니다. 예: `https://cjchurch.vercel.app`. 아래에서는 이 주소를 **앱 주소**라고 부릅니다.
4. Supabase **Authentication → URL Configuration**에서 Site URL을 앱 주소로 바꾸고, Redirect URLs에도 앱 주소를 추가합니다.

### 3. 카카오 로그인

1. https://developers.kakao.com → 내 애플리케이션 → 애플리케이션 추가 (앱 이름: 청주교회).
2. **앱 설정 → 플랫폼 → Web**에 앱 주소를 등록합니다.
3. **제품 설정 → 카카오 로그인**을 활성화합니다.
   - Redirect URI: `https://<프로젝트ID>.supabase.co/auth/v1/callback`
4. **동의항목**에서 닉네임과 프로필 사진을 켭니다.
   - 이메일(account_email)은 비즈 앱으로 전환해야 받을 수 있습니다. 전환하지 않을 거라면 Supabase의 카카오 설정에서 "이메일 없는 사용자 허용" 옵션을 켜세요. 옵션 이름은 Supabase 화면에서 확인하세요.
5. **보안**에서 Client Secret 코드를 만들고 활성화합니다.
6. Supabase **Authentication → Providers → Kakao**를 켭니다.
   - Client ID: REST API 키
   - Client Secret: 5번에서 만든 코드

### 4. 네이버 로그인

1. https://developers.naver.com → Application → 애플리케이션 등록.
   - 사용 API: 네이버 로그인
   - 제공 정보: 회원이름(필수). 이메일은 선택으로 두어도 됩니다.
   - 서비스 환경 PC웹·모바일웹의 서비스 URL: 앱 주소
   - Callback URL: `앱 주소/naver-callback.html`
2. Client ID와 Client Secret을 받습니다.
3. 컴퓨터에 Supabase CLI를 설치한 뒤 이 폴더에서 실행합니다.

```bash
supabase login
```

```bash
supabase link --project-ref <프로젝트ID>
```

```bash
supabase secrets set NAVER_CLIENT_ID=<Client ID> NAVER_CLIENT_SECRET=<Client Secret> APP_ORIGIN=<앱 주소>
```

```bash
supabase functions deploy naver-auth --no-verify-jwt
```

4. Vercel 환경 변수 `VITE_NAVER_CLIENT_ID`에 Client ID를 넣고 다시 배포합니다.
5. 네이버 앱은 **개발 중** 상태에서는 멤버로 등록한 네이버 계정만 로그인할 수 있습니다. 성도 모두가 쓰려면 **검수 요청**을 해서 서비스 적용 상태로 바꾸세요.

> Client Secret은 절대 앱 환경 변수(VITE_…)에 넣지 마세요. 그 값은 누구나 볼 수 있는 앱 코드에 들어갑니다. Secret은 위처럼 `supabase secrets`에만 넣습니다.

### 5. Google 로그인

1. https://console.cloud.google.com → API 및 서비스 → OAuth 동의 화면을 만듭니다 (외부, 앱 이름 청주교회).
2. 사용자 인증 정보 → OAuth 클라이언트 ID → 웹 애플리케이션.
   - 승인된 리디렉션 URI: `https://<프로젝트ID>.supabase.co/auth/v1/callback`
3. Supabase **Authentication → Providers → Google**에 클라이언트 ID와 보안 비밀을 넣습니다.

### 6. 첫 관리자 지정

1. 앱에 본인 계정으로 한 번 로그인합니다.
2. Supabase SQL Editor에서 실행합니다.

```sql
update public.profiles set role = 'admin' where name = '본인 이름';
```

3. 이후에는 앱의 **관리 → 회원** 목록에서 버튼으로 다른 관리자를 지정할 수 있습니다.

---

## 매주 주보 올리기

**관리 → 이번 주 주보 올리기**에 아래처럼 붙여 넣고 한 번에 올립니다.

- **본문 구절**: 한 줄에 하나씩 `롬 8:28 | 또한 우리는 …` 형식으로 적습니다.
- **메시지 개요**: 주보의 Ⅰ, Ⅱ, Ⅲ을 그대로 붙여 넣습니다.
- **알려드립니다**: 공지마다 빈 줄로 구분합니다. 첫 줄은 제목이고, 제목 앞에 `[고정]`을 붙이면 맨 위에 고정됩니다.
- **새 일정**: 한 줄에 하나씩 `2026-12-20 | 19:30 | 어린이 잔치 | 집회소` 형식으로 적습니다. 시간과 장소는 비워도 됩니다.

새 주보를 올리면 홈의 "이번 주 말씀"과 소식 맨 위가 새 주보로 바뀝니다. 지난 주보는 말씀 탭 아래에 남습니다.

## 성도들이 설치하는 방법

- **아이폰**: Safari로 앱 주소 열기 → 공유 버튼 → **홈 화면에 추가**
- **안드로이드**: Chrome으로 앱 주소 열기 → 메뉴 → **앱 설치** 또는 **홈 화면에 추가**

카카오톡 단체방에 앱 주소를 공유하면 됩니다.

## 누가 무엇을 볼 수 있나

| | 로그인 전 | 회원 | 관리자 |
|---|---|---|---|
| 교회 정보, 주간 집회 | 보기 | 보기 | 수정 |
| 주보, 소식, 일정, 추천 링크 | — | 보기 | 수정 |
| 회원 목록 | — | 본인만 | 전체, 역할 변경 |

이 규칙은 데이터베이스(Row Level Security)에 걸려 있습니다. 그래서 앱 코드를 고쳐도 일반 회원은 글을 쓰거나 스스로 관리자가 될 수 없습니다.

## 주의할 점

- **쿠팡 파트너스**: 추천 화면과 홈에 수수료 고지 문구가 항상 나옵니다. 지우지 마세요. 쿠팡 파트너스 사이트에 앱 주소를 등록해 두어야 합니다.
- **성경 본문 저작권**: 주보에 쓰는 번역본은 출판사에 저작권이 있을 수 있습니다. 교회 회원에게만 보이게 해 두었지만, 앱을 공개로 바꾸려면 먼저 출판사에 사용 범위를 확인하세요.
- **개인정보**: 카카오·네이버·Google에서 받은 이름만 화면에 씁니다. 앱을 공개하기 전에 간단한 개인정보 처리방침 페이지를 만드세요. 카카오·네이버 검수에서 요구할 수 있습니다.

## 개발

```bash
npm install
```

```bash
cp .env.example .env
```

```bash
npm run dev
```

## 시제품

`prototype/index.html`은 처음에 만든 한 파일짜리 시제품입니다. Claude 페이지에서 돌아가도록 만든 것이라 소셜 로그인은 없습니다. 실제 앱은 이 저장소의 나머지 코드입니다.
