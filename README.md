# TRADY

SNS·게임 계정 거래 커뮤니티 사이트입니다. 인수인계 문서는
[HANDOFF.md](HANDOFF.md), 현재 상태는 [STATE.md](STATE.md), 남은 일은
[TODO.md](TODO.md), 디자인 규칙은 [NOTES.md](NOTES.md)를 먼저 읽어 주세요.

```sh
npm install
npm run dev    # http://localhost:3000 (화면만. /api 는 동작하지 않음)
npm run build
```

Account trading site. `index.html`, `src/main.js` and `src/style.css` build to a
static site with Vite. `/api/*` is served by `worker.js` on Cloudflare Workers
with a D1 database.

## Customer webhooks (Svix)

`server/webhooks.ts` sends TRADY's key events to customer webhook endpoints with
[Svix](https://docs.svix.com/quickstart). Svix signs each message to the Standard
Webhooks spec, retries failed deliveries and keeps the delivery logs.

Run this code on the server, not in the browser: `SVIX_API_KEY` must stay secret.

### Setup

1. Create an API key on the [Svix API Access page](https://dashboard.svix.com/api-access).
2. Copy `.env.example` to `.env.local` and set `SVIX_API_KEY`.
3. Send one test event:

```sh
npm run webhooks:demo
```

### Usage

`server/webhooks.ts` exports:

- `getSvixClient()` – the Svix client, made with `SVIX_API_KEY`.
- `ensureCustomerApplication(userId, name)` – gets or creates the Svix
  application of a user. Pass your own user id as the uid.
- `sendWebhookEvent({ appId, eventType, payload, eventId })` – sends one key
  event (see `KEY_EVENTS`) through Svix and returns the message id.
