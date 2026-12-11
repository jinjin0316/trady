# TRADY 인수인계 문서 (HANDOFF)

이 문서 하나만 읽으면 이 프로젝트를 실행하고 이어서 고칠 수 있게 정리했습니다.
마지막 갱신: 2026-12-11

---

## 1. 이 사이트는 무엇인가

TRADY는 **SNS·게임 계정을 사고파는 한국어 커뮤니티 사이트**입니다.
모바일 화면을 먼저 만들었고, 데스크톱에서도 보이게 했습니다.

- 판매 글: 인스타그램·틱톡·유튜브·게임·기타 계정을 판매
- 구매 글: 같은 분류로 계정을 구함
- 회원: 이메일 인증 후 가입, 로그인, 마이페이지
- 관리자: 회원 목록 조회와 회원 삭제

**사용자는 코딩을 하지 않습니다.** 모든 답변과 화면 문구는 한국어여야 합니다.

---

## 2. 기술 스택

|층|기술|설명|
|---|---|---|
|화면|HTML + CSS + 바닐라 JavaScript|프레임워크 없음. React/Vue 금지(기존 코드 스타일 유지)|
|빌드|Vite 5 (멀티 페이지)|`index.html`, `sell.html`, `buy.html`, `my.html`을 각각 번들로 만듦|
|서버|Cloudflare Worker (`worker.js`)|`/api/*`만 처리. 나머지 요청은 정적 자산으로 넘김|
|DB|Cloudflare D1 (SQLite)|`env.DB` 바인딩. 테이블은 첫 요청 때 자동 생성|
|메일|Resend API|회원가입 6자리 인증코드 발송|
|배포|Cloudflare Workers + Workers Assets|`sites.manifest.json` 사용. 진입점 `worker.js`, 자산 폴더 `dist`|

정적 파일은 Worker가 `env.ASSETS.fetch(request)`로 제공합니다.

---

## 3. 실행 방법

```sh
npm install          # 의존성 설치
npm run dev          # 개발 서버: http://localhost:3000
npm run build        # dist/ 생성
npm run preview      # 빌드 결과 미리보기
npm run typecheck    # tsc --noEmit (server/*.ts만 검사)
```

### 중요: 로컬에서는 `/api` 가 동작하지 않습니다

`npm run dev`는 Vite만 실행하므로 `worker.js`의 API가 없습니다.
그래서 로컬에서는 화면 모양만 확인할 수 있고, 로그인·회원가입·글 등록은 404가 납니다.

API까지 시험하려면 둘 중 하나를 하세요.

1. Cloudflare Wrangler로 Worker + D1을 로컬에 띄운다.
   - `wrangler dev`를 쓰려면 `wrangler.toml`(또는 `wrangler.jsonc`)을 만들고
     `DB`(D1)와 `ASSETS` 바인딩을 설정해야 합니다. 이 저장소에는 아직 없습니다.
2. Freebuff의 사이트 배포(미리보기)에 올려서 시험한다.
   - 배포 주소: `https://trady-1wumdj-preview.freebuff.site`

### 배포

- `npm run build` → `dist/` 생성
- `sites.manifest.json`을 사용하는 배포 도구로 올립니다(진입점 `worker.js`).
- 같은 방식으로 Cloudflare Workers에 직접 올려도 됩니다.
- **운영(production) 배포는 사용자 승인 없이 하지 마세요.**

---

## 4. 환경변수와 바인딩

`.env.example`에 이름만 적어 두었습니다. 실제 값은 절대 저장소에 넣지 마세요.

|이름|종류|필수|설명|
|---|---|---|---|
|`RESEND_API_KEY`|비밀값|필수|Resend 이메일 발송 키. 없으면 인증코드 발송이 502로 실패|
|`EMAIL_FROM`|설정|선택|보내는 사람. 기본값 `TRADY <onboarding@resend.dev>`|
|`DB`|D1 바인딩|필수|회원·세션·게시글·인증코드 저장|
|`ASSETS`|Assets 바인딩|필수|`dist/` 정적 파일 제공|
|`SVIX_API_KEY`|비밀값|선택|`server/webhooks.ts`용. 화면 기능과 무관|

값을 넣는 곳: Cloudflare 대시보드의 해당 배포 → Settings → Environment Variables / Bindings.
D1 데이터베이스는 `DB`라는 이름으로 바인딩해야 합니다.

---

## 5. 폴더 구조

```
.
├─ index.html            홈. 비회원은 히어로+카테고리, 회원은 내 홈(피드)
├─ sell.html             판매 등록 폼 + 최근 판매 글 목록 + 검색
├─ buy.html              구매 등록 폼 + 최근 판매 글 목록 + 검색
├─ my.html               마이페이지(내 정보, 로그아웃)
├─ worker.js             Cloudflare Worker: /api/* 전체. DB 스키마 자동 생성
├─ public/
│  ├─ admin.html         관리자 패널(회원 목록·통계·삭제). /admin 으로 접근
│  └─ hero-tv.webp       홈 히어로 이미지(700×520, 약 4.4KB)
├─ src/
│  ├─ style.css          공통 디자인, 헤더, 히어로, 하단 탭바, 등록 팬
│  ├─ my-trade.css       내 거래 화면 스타일(홈에서만 사용)
│  ├─ auth.css           로그인·회원가입 모달, 토스트
│  ├─ market.css         sell/buy/my 페이지 공통 스타일
│  ├─ main.js            홈: 메뉴, 로그인 상태, 회원 홈, 내 거래, 모달, 검증, 이메일 인증
│  ├─ market.js          sell/buy: 로그인 확인, 폼 검증, 글 등록, 목록·검색
│  ├─ my.js              my: 세션 확인, 내 정보 표시, 로그아웃
│  └─ register-fan.js    하단 중앙 '등록' → 판매·구매 팬 메뉴
├─ server/
│  ├─ webhooks.ts        Svix 고객 웹훅(선택 기능, 사이트 화면과 무관)
│  └─ demo.ts            웹훅 데모 실행 스크립트
├─ sites.manifest.json   배포 설정
├─ vite.config.js        멀티 페이지 입력 설정
├─ tsconfig.json         server/*.ts 타입 검사 설정
├─ README.md             Svix 웹훅 설명(기존 문서)
├─ HANDOFF.md            이 문서
├─ STATE.md              지금 상태
├─ TODO.md               남은 일
└─ NOTES.md              디자인·동작 규칙
```

`dist/`, `node_modules/`, `.env*`(예시 제외)는 저장소에 넣지 않습니다.

---

## 6. 데이터베이스

`worker.js`의 `ensureSchema()`가 첫 API 요청 때 `CREATE TABLE IF NOT EXISTS`로 만듭니다.
직접 SQL을 실행하지 않아도 됩니다.

|테이블|주요 컬럼|설명|
|---|---|---|
|`users`|id, username, email, nickname, name, salt, password_hash, is_admin, created_at|아이디·이메일·닉네임은 대소문자 무시 유니크|
|`sessions`|token_hash, user_id, expires_at, created_at|쿠키 토큰의 SHA-256만 저장. 7일 유효|
|`listings`|id, user_id, type, category, platform, content, followers, title, price, description, created_at|`type`은 `sell` 또는 `buy`. `platform`은 게임 이름, `content`는 콘텐츠 분야|
|`email_verifications`|email, code_hash, expires_at, verified_at, attempts, send_count, last_sent_at|인증코드 10분, 인증 후 30분 안에 가입 가능|

- 비밀번호: PBKDF2-SHA256, 100,000회, 사용자별 salt
- 세션 쿠키 이름: `trady_session` (HttpOnly, Secure, SameSite=Lax)
- 관리자 판별: 가입 이메일이 `tradyoffice@gmail.com`이면 `is_admin = 1`

---

## 7. API 목록 (`worker.js`)

|메서드|경로|설명|
|---|---|---|
|POST|`/api/auth/send-code`|인증코드 발송(60초 쿨다운, 하루 5회)|
|POST|`/api/auth/verify-code`|인증코드 확인(5회 실패 제한)|
|POST|`/api/auth/signup`|가입 + 세션 쿠키 발급|
|POST|`/api/auth/login`|로그인(아이디 또는 이메일)|
|POST|`/api/auth/logout`|세션 삭제|
|GET|`/api/auth/me`|현재 로그인 사용자|
|GET|`/api/check?field=&value=`|아이디·이메일·닉네임 중복 확인|
|GET|`/api/listings?type=sell|buy&limit=`|글 목록(최신순, 최대 30)|
|POST|`/api/listings`|글 등록(로그인 필요)|
|GET|`/api/my/listings`|내가 쓴 글 목록 + 판매·구매 건수(로그인 필요)|
|POST|`/api/my/listings/delete`|내 글 삭제, 본인 글만 가능(로그인 필요)|
|GET|`/api/admin/users`|회원 목록 + 통계(관리자만)|
|POST|`/api/admin/users/delete`|회원 삭제(관리자만)|

POST 요청은 `Origin` 헤더가 사이트 주소와 다르면 403으로 거절합니다.
응답 형식은 `{ ok: true, ... }` 또는 `{ ok: false, message, fields }`입니다.

---

## 8. 지금 구현된 기능

- 홈: 히어로, 카테고리 카드(인스타그램·틱톡·유튜브·게임·기타), 인기 계정, 최근 등록
- 로그인한 회원의 홈: 인사말 + 최신 판매/구매 글 4개씩
- 상단: 로고, 메뉴, 검색창(모든 페이지). 탭 이동은 하단 탭바가 담당
- 하단 탭바 5칸: 계정 거래 · 내 거래 · 등록(중앙 +) · 내 채팅 · MY
- 등록 버튼: 누르면 판매·구매 알약 버튼 2개가 위쪽 좌우 45도로 펼쳐짐
- 회원가입: 항목별 검증, 아이디·이메일·닉네임 중복 확인, 이메일 6자리 인증 필수
- 로그인/로그아웃, 세션 쿠키, 7일 유지
- 판매·구매 등록 폼: 분류에 따라 게임 이름/콘텐츠 분야/팔로워 수 입력칸이 나타남
- 글 목록: 최신순 카드, 가격·닉네임·날짜 표시, 검색어 필터
- 마이페이지: 내 정보, 로그아웃, 관리자면 관리자 링크
- 내 거래(홈 하단 `#my-trade`): 로그인한 회원의 판매·구매 글 목록, 건수, 글 삭제
  - 비회원은 "로그인이 필요합니다" 안내와 로그인·회원가입 버튼을 봄
  - 내 글이 하나도 없으면 예시 글 3건과 안내 문구를 보여 줌 (`SAMPLE_MY_LISTINGS`)
- 관리자 패널(`/admin`): 총회원·관리자·오늘 가입 수, 회원 목록, 회원 삭제

---

## 9. 아직 안 된 것 (자세한 목록은 TODO.md)

- 내 거래의 글 수정과 상태 변경(판매중 · 거래중 · 거래완료)은 아직 없음(목록·삭제만 가능)
- 하단 "내 채팅" 탭: `/#chat` 대상 없음
- 글 상세 페이지, 찜, 신고, 실제 채팅 기능 없음
- 카테고리 필터, 정렬, 페이지 나누기 없음
- 게시물 데이터(샘플 글)가 아직 없음. DB가 비어 있음
- `.env`/`wrangler.toml` 없음 → 로컬에서 API 시험 불가

---

## 10. 고칠 때 주의할 점

1. **`worker.js`의 보안 부분은 함부로 바꾸지 마세요**: 비밀번호 해시, 세션 쿠키 옵션,
   Origin 검사, 관리자 이메일 상수(`ADMIN_EMAIL`), 인증코드 제한.
2. **관리자 이메일은 `tradyoffice@gmail.com`으로 고정**되어 있습니다. 바꾸려면 사용자에게 확인하세요.
3. **프런트와 서버 검증이 중복**되어 있습니다. 입력 규칙을 바꾸면
   `src/main.js`(가입), `src/market.js`(글 등록), `worker.js`(서버) 세 곳을 같이 고치세요.
   한쪽만 고치면 화면은 통과하지만 서버가 400을 돌려줍니다.
4. **하단 탭바 HTML은 4개 페이지에 똑같이 복사**되어 있습니다
   (`index.html`, `sell.html`, `buy.html`, `my.html`). 하나를 고치면 넷 다 고치세요.
5. **`register-fan.js`는 4개 페이지 모두에서 import**됩니다. 등록 버튼이 없는 페이지에서도 안전하게
   동작하도록 `if (trigger)`로 감싸져 있으니 이 구조를 유지하세요.
6. **개인키·토큰·비밀번호를 코드에 넣지 마세요.** 비밀값은 배포 환경변수에만 둡니다.
7. 새 페이지를 추가하면 `vite.config.js`의 `rollupOptions.input`에도 넣어야 `dist/`에 나옵니다.
8. `public/` 안의 파일은 빌드 시 `dist/` 루트로 그대로 복사됩니다. 그래서 `/admin`은 `public/admin.html`입니다.
9. 사이트 문구는 전부 한국어로 유지하세요. 영어·중국어를 섞지 마세요.
10. `npm run build`가 통과하는지 항상 확인하세요. 타입 검사는 `npm run typecheck`입니다.

---

## 11. 이어받는 AI가 할 일 순서

1. `npm install` → `npm run dev`로 화면이 뜨는지 확인
2. `STATE.md`, `TODO.md`, `NOTES.md`를 읽는다
3. 고칠 파일을 정하고, 위 10번 주의사항을 지킨다
4. `npm run build`로 확인한다
5. 사용자에게 "무엇을 바꿨고, 무엇을 확인했고, 무엇을 확인하지 못했는지"를 한국어로 짧게 알린다

---

## 12. 저장소에 없는 파일 안내

두 파일은 저장소에 넣지 않았습니다. `trady-source.zip`에는 들어 있습니다.

1. **`public/hero-tv.png`** (홈 히어로 이미지의 PNG 원본, 약 881KB)
   사이트는 저장소에 있는 `public/hero-tv.webp`(700×520, 약 4.4KB)를 사용합니다.
   웹P를 지원하지 않는 아주 오래된 브라우저까지 맞추려면 PNG를 `public/`에 넣고
   `index.html`의 `<img src="/hero-tv.webp">`를 `/hero-tv.png`로 바꾸면 됩니다.

2. **`package-lock.json`** (설치 버전 고정 파일)
   없어도 `npm install`로 설치됩니다. 버전은 `package.json`에 적혀 있습니다.
