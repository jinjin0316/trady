const ADMIN_EMAIL = "tradyoffice@gmail.com";
const SESSION_COOKIE = "trady_session";
const SESSION_TTL = 60 * 60 * 24 * 7;
const PBKDF2_ITERATIONS = 100000;

let schemaReady = false;

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...headers,
    },
  });
}

function fail(status, message, fields) {
  return json({ ok: false, message, fields: fields || undefined }, status);
}

function bytesToB64(bytes) {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

function b64ToBytes(value) {
  const bin = atob(value);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

function randomToken() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return bytesToB64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function hashPassword(password, salt) {
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(password),
    { name: "PBKDF2" },
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: b64ToBytes(salt), iterations: PBKDF2_ITERATIONS, hash: "SHA-256" },
    key,
    256
  );
  return bytesToB64(new Uint8Array(bits));
}

function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index === -1) continue;
    out[part.slice(0, index).trim()] = part.slice(index + 1).trim();
  }
  return out;
}

function sessionCookie(token, maxAge) {
  return `${SESSION_COOKIE}=${token}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${maxAge}`;
}

function publicUser(row) {
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    nickname: row.nickname,
    name: row.name,
    is_admin: Boolean(row.is_admin),
    created_at: row.created_at,
  };
}

async function ensureSchema(env) {
  if (schemaReady) return;
  await env.DB.batch([
    env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT NOT NULL COLLATE NOCASE UNIQUE,
        email TEXT NOT NULL COLLATE NOCASE UNIQUE,
        nickname TEXT NOT NULL COLLATE NOCASE UNIQUE,
        name TEXT NOT NULL,
        salt TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        is_admin INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`
    ),
    env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS sessions (
        token_hash TEXT PRIMARY KEY,
        user_id INTEGER NOT NULL,
        expires_at INTEGER NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`
    ),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions(user_id)"),
    env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS listings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        type TEXT NOT NULL,
        category TEXT NOT NULL,
        platform TEXT NOT NULL,
        title TEXT NOT NULL,
        price INTEGER NOT NULL,
        description TEXT NOT NULL,
        contact TEXT NOT NULL DEFAULT '',
        content TEXT NOT NULL DEFAULT '',
        followers INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`
    ),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS listings_type_idx ON listings(type, id DESC)"),
    env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS email_verifications (
        email TEXT PRIMARY KEY COLLATE NOCASE,
        code_hash TEXT NOT NULL,
        expires_at INTEGER NOT NULL,
        verified_at INTEGER,
        attempts INTEGER NOT NULL DEFAULT 0,
        send_count INTEGER NOT NULL DEFAULT 1,
        last_sent_at INTEGER NOT NULL
      )`
    ),
  ]);

  const columns = await env.DB.prepare("PRAGMA table_info(listings)").all();
  const columnNames = new Set(columns.results.map((column) => column.name));
  if (!columnNames.has("content")) {
    await env.DB.prepare("ALTER TABLE listings ADD COLUMN content TEXT NOT NULL DEFAULT ''").run();
  }
  if (!columnNames.has("followers")) {
    await env.DB.prepare("ALTER TABLE listings ADD COLUMN followers INTEGER NOT NULL DEFAULT 0").run();
  }

  schemaReady = true;
}

async function getSessionUser(request, env) {
  const cookies = parseCookies(request.headers.get("cookie"));
  const token = cookies[SESSION_COOKIE];
  if (!token) return null;
  const hash = await sha256Hex(token);
  const row = await env.DB.prepare(
    `SELECT u.id, u.username, u.email, u.nickname, u.name, u.is_admin, u.created_at
     FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > ?`
  )
    .bind(hash, Math.floor(Date.now() / 1000))
    .first();
  return row || null;
}

async function createSession(env, userId) {
  const token = randomToken();
  const tokenHash = await sha256Hex(token);
  const expiresAt = Math.floor(Date.now() / 1000) + SESSION_TTL;
  await env.DB.prepare(
    "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)"
  )
    .bind(tokenHash, userId, expiresAt)
    .run();
  return token;
}

function validateSignup(data) {
  const errors = {};
  const username = String(data.username || "").trim();
  const email = String(data.email || "").trim().toLowerCase();
  const nickname = String(data.nickname || "").trim();
  const name = String(data.name || "").trim();
  const password = String(data.password || "");
  const passwordConfirm = String(data.passwordConfirm || "");

  if (!username) errors.username = "아이디를 입력해 주세요.";
  else if (!/^[A-Za-z0-9_]{4,24}$/.test(username))
    errors.username = "아이디는 영문, 숫자, 밑줄 4~24자로 입력해 주세요.";

  if (!email) errors.email = "이메일을 입력해 주세요.";
  else if (email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email))
    errors.email = "올바른 이메일 주소를 입력해 주세요.";

  if (!nickname) errors.nickname = "닉네임을 입력해 주세요.";
  else if (!/^[A-Za-z0-9가-힣_-]{2,24}$/.test(nickname))
    errors.nickname = "닉네임은 문자, 숫자, 밑줄, 하이픈 2~24자로 입력해 주세요.";

  if (!name) errors.name = "이름을 입력해 주세요.";
  else if (name.length > 40) errors.name = "이름은 40자 이하로 입력해 주세요.";

  if (!password) errors.password = "비밀번호를 입력해 주세요.";
  else if (password.length < 6 || password.length > 128 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password))
    errors.password = "비밀번호는 영문과 숫자를 포함한 6~128자로 입력해 주세요.";

  if (!passwordConfirm) errors.passwordConfirm = "비밀번호를 한 번 더 입력해 주세요.";
  else if (password !== passwordConfirm) errors.passwordConfirm = "비밀번호가 일치하지 않습니다.";

  return { errors, values: { username, email, nickname, name, password, passwordConfirm } };
}

const CODE_TTL = 10 * 60;
const VERIFIED_TTL = 30 * 60;
const CODE_COOLDOWN = 60;
const CODE_MAX_SENDS = 5;
const CODE_MAX_ATTEMPTS = 5;
const RESEND_ENDPOINT = "https://api.resend.com/emails";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function randomCode() {
  const value = crypto.getRandomValues(new Uint32Array(1))[0] % 1000000;
  return String(value).padStart(6, "0");
}

function verificationHash(email, code) {
  return sha256Hex(`trady:${email}:${code}`);
}

async function sendVerificationEmail(env, email, code) {
  const apiKey = env.RESEND_API_KEY;
  if (!apiKey) return { ok: false, detail: "RESEND_API_KEY is not set" };

  const from = env.EMAIL_FROM || "TRADY <onboarding@resend.dev>";
  const text =
    `TRADY 이메일 인증코드: ${code}\n\n` +
    `10분 안에 회원가입 화면에 입력해 주세요. 본인이 요청하지 않았다면 이 메일을 무시하세요.`;
  const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;color:#17171c">
      <p style="margin:0 0 8px;font-size:13px;letter-spacing:0.14em;color:#5b2be0;font-weight:700">TRADY</p>
      <h1 style="margin:0 0 16px;font-size:22px">이메일 인증코드</h1>
      <p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:#3b3b45">아래 6자리 코드를 회원가입 화면에 입력해 주세요.</p>
      <p style="margin:0 0 20px;padding:16px;border-radius:12px;background:#f4f0ff;text-align:center;font-size:30px;font-weight:700;letter-spacing:0.3em;color:#5b2be0">${code}</p>
      <p style="margin:0;font-size:13px;line-height:1.6;color:#7a7a85">이 코드는 10분 동안 유효합니다. 본인이 요청하지 않았다면 이 메일을 무시하세요.</p>
    </div>`;

  let response;
  try {
    response = await fetch(RESEND_ENDPOINT, {
      method: "POST",
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [email],
        subject: "[TRADY] 이메일 인증코드",
        text,
        html,
      }),
    });
  } catch (error) {
    console.error("resend network error", error);
    return { ok: false, detail: "메일 서버에 연결하지 못했습니다." };
  }

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    console.error("resend error", response.status, payload);
    const detail =
      payload && typeof payload.message === "string"
        ? payload.message.slice(0, 240)
        : `HTTP ${response.status}`;
    return { ok: false, detail };
  }
  return { ok: true, id: payload && payload.id };
}

async function handleSendCode(request, env) {
  const body = await request.json().catch(() => null);
  if (!body) return fail(400, "잘못된 요청입니다.");

  const email = String(body.email || "").trim().toLowerCase();
  if (!email) return fail(400, "이메일을 입력해 주세요.", { email: "이메일을 입력해 주세요." });
  if (email.length > 120 || !EMAIL_RE.test(email))
    return fail(400, "올바른 이메일 주소를 입력해 주세요.", { email: "올바른 이메일 주소를 입력해 주세요." });

  const existing = await env.DB.prepare("SELECT id FROM users WHERE email = ? LIMIT 1")
    .bind(email)
    .first();
  if (existing) return fail(409, "이미 가입된 이메일입니다.", { email: "이미 가입된 이메일입니다." });

  const now = Math.floor(Date.now() / 1000);
  const previous = await env.DB.prepare(
    "SELECT send_count, last_sent_at FROM email_verifications WHERE email = ?"
  )
    .bind(email)
    .first();

  let sendCount = 1;
  if (previous) {
    const lastSent = Number(previous.last_sent_at);
    const wait = CODE_COOLDOWN - (now - lastSent);
    if (wait > 0) {
      return fail(429, `인증코드는 ${wait}초 후에 다시 보낼 수 있습니다.`);
    }
    sendCount = now - lastSent > 86400 ? 1 : Number(previous.send_count) + 1;
    if (sendCount > CODE_MAX_SENDS) {
      return fail(429, "인증코드를 24시간 안에 5번까지 보낼 수 있습니다. 내일 다시 시도해 주세요.");
    }
  }

  const code = randomCode();
  const hash = await verificationHash(email, code);
  const sent = await sendVerificationEmail(env, email, code);
  if (!sent.ok) {
    return json(
      { ok: false, message: "인증코드 이메일을 보내지 못했습니다. 이메일 주소를 확인해 주세요.", detail: sent.detail },
      502
    );
  }

  await env.DB.prepare(
    `INSERT INTO email_verifications (email, code_hash, expires_at, verified_at, attempts, send_count, last_sent_at)
     VALUES (?, ?, ?, NULL, 0, ?, ?)
     ON CONFLICT(email) DO UPDATE SET
       code_hash = excluded.code_hash,
       expires_at = excluded.expires_at,
       verified_at = NULL,
       attempts = 0,
       send_count = excluded.send_count,
       last_sent_at = excluded.last_sent_at`
  )
    .bind(email, hash, now + CODE_TTL, sendCount, now)
    .run();

  return json({ ok: true, expiresIn: CODE_TTL, cooldown: CODE_COOLDOWN });
}

async function handleVerifyCode(request, env) {
  const body = await request.json().catch(() => null);
  if (!body) return fail(400, "잘못된 요청입니다.");

  const email = String(body.email || "").trim().toLowerCase();
  const code = String(body.code || "").trim();
  const errors = {};
  if (!email) errors.email = "이메일을 입력해 주세요.";
  else if (email.length > 120 || !EMAIL_RE.test(email)) errors.email = "올바른 이메일 주소를 입력해 주세요.";
  if (!code) errors.code = "인증코드를 입력해 주세요.";
  else if (!/^\d{6}$/.test(code)) errors.code = "인증코드는 숫자 6자리입니다.";
  if (Object.keys(errors).length) return fail(400, "인증코드를 확인해 주세요.", errors);

  const now = Math.floor(Date.now() / 1000);
  const row = await env.DB.prepare(
    "SELECT code_hash, expires_at, attempts FROM email_verifications WHERE email = ?"
  )
    .bind(email)
    .first();

  if (!row) {
    return fail(400, "인증코드를 다시 보내 주세요.", { code: "인증코드를 다시 보내 주세요." });
  }
  if (Number(row.expires_at) < now) {
    return fail(400, "인증코드가 만료되었습니다. 다시 보내 주세요.", { code: "인증코드가 만료되었습니다. 다시 보내 주세요." });
  }
  if (Number(row.attempts) >= CODE_MAX_ATTEMPTS) {
    return fail(429, "인증 시도가 너무 많습니다. 인증코드를 다시 보내 주세요.", {
      code: "인증 시도가 너무 많습니다. 인증코드를 다시 보내 주세요.",
    });
  }

  const hash = await verificationHash(email, code);
  if (hash !== row.code_hash) {
    await env.DB.prepare("UPDATE email_verifications SET attempts = attempts + 1 WHERE email = ?")
      .bind(email)
      .run();
    return fail(400, "인증코드가 올바르지 않습니다.", { code: "인증코드가 올바르지 않습니다." });
  }

  await env.DB.prepare("UPDATE email_verifications SET verified_at = ?, attempts = 0 WHERE email = ?")
    .bind(now, email)
    .run();
  return json({ ok: true });
}

async function handleSignup(request, env) {
  const body = await request.json().catch(() => null);
  if (!body) return fail(400, "잘못된 요청입니다.");

  const { errors, values } = validateSignup(body);
  if (Object.keys(errors).length) {
    return fail(400, "입력한 내용을 확인해 주세요.", errors);
  }

  const found = await env.DB.batch([
    env.DB.prepare("SELECT id FROM users WHERE username = ?").bind(values.username),
    env.DB.prepare("SELECT id FROM users WHERE email = ?").bind(values.email),
    env.DB.prepare("SELECT id FROM users WHERE nickname = ?").bind(values.nickname),
  ]);
  if (found[0].results.length) errors.username = "이미 사용 중인 아이디입니다.";
  if (found[1].results.length) errors.email = "이미 가입된 이메일입니다.";
  if (found[2].results.length) errors.nickname = "이미 사용 중인 닉네임입니다.";
  if (Object.keys(errors).length) {
    return fail(409, "이미 사용 중인 정보가 있습니다.", errors);
  }

  const code = String(body.code || "").trim();
  const now = Math.floor(Date.now() / 1000);
  const verification = await env.DB.prepare(
    "SELECT code_hash, verified_at FROM email_verifications WHERE email = ?"
  )
    .bind(values.email)
    .first();
  const verifiedAt = verification && verification.verified_at ? Number(verification.verified_at) : 0;
  const verified =
    Boolean(verification) &&
    /^\d{6}$/.test(code) &&
    verifiedAt > 0 &&
    now - verifiedAt <= VERIFIED_TTL &&
    verification.code_hash === (await verificationHash(values.email, code));
  if (!verified) {
    return fail(400, "이메일 인증을 완료해 주세요.", { email: "이메일 인증을 완료해 주세요." });
  }

  const salt = bytesToB64(crypto.getRandomValues(new Uint8Array(16)));
  const passwordHash = await hashPassword(values.password, salt);
  const isAdmin = values.email === ADMIN_EMAIL ? 1 : 0;

  let result;
  try {
    result = await env.DB.prepare(
      `INSERT INTO users (username, email, nickname, name, salt, password_hash, is_admin)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(values.username, values.email, values.nickname, values.name, salt, passwordHash, isAdmin)
      .run();
  } catch (error) {
    if (String(error.message || "").includes("UNIQUE")) {
      return fail(409, "이미 사용 중인 정보가 있습니다.");
    }
    throw error;
  }

  const userId = result.meta.last_row_id;
  await env.DB.prepare("DELETE FROM email_verifications WHERE email = ?").bind(values.email).run();
  const token = await createSession(env, userId);
  const row = await env.DB.prepare(
    "SELECT id, username, email, nickname, name, is_admin, created_at FROM users WHERE id = ?"
  )
    .bind(userId)
    .first();

  return json({ ok: true, user: publicUser(row) }, 200, {
    "set-cookie": sessionCookie(token, SESSION_TTL),
  });
}

async function handleLogin(request, env) {
  const body = await request.json().catch(() => null);
  if (!body) return fail(400, "잘못된 요청입니다.");

  const identifier = String(body.identifier || "").trim();
  const password = String(body.password || "");
  const errors = {};
  if (!identifier) errors.identifier = "아이디 또는 이메일을 입력해 주세요.";
  if (!password) errors.password = "비밀번호를 입력해 주세요.";
  if (Object.keys(errors).length) return fail(400, "모든 항목을 입력해 주세요.", errors);

  const row = await env.DB.prepare("SELECT * FROM users WHERE username = ? OR email = ? LIMIT 1")
    .bind(identifier, identifier)
    .first();
  if (!row) return fail(401, "아이디 또는 비밀번호가 올바르지 않습니다.");

  const hash = await hashPassword(password, row.salt);
  if (hash !== row.password_hash) {
    return fail(401, "아이디 또는 비밀번호가 올바르지 않습니다.");
  }

  const token = await createSession(env, row.id);
  return json({ ok: true, user: publicUser(row) }, 200, {
    "set-cookie": sessionCookie(token, SESSION_TTL),
  });
}

async function handleLogout(request, env) {
  const cookies = parseCookies(request.headers.get("cookie"));
  const token = cookies[SESSION_COOKIE];
  if (token) {
    const hash = await sha256Hex(token);
    await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(hash).run();
  }
  return json({ ok: true }, 200, { "set-cookie": sessionCookie("", 0) });
}

async function handleCheck(url, env) {
  const field = url.searchParams.get("field") || "";
  const value = (url.searchParams.get("value") || "").trim();
  if (!["username", "email", "nickname"].includes(field)) {
    return fail(400, "잘못된 요청입니다.");
  }
  if (!value) return fail(400, "확인할 값을 입력해 주세요.");
  const column = field === "username" ? "username" : field === "email" ? "email" : "nickname";
  const row = await env.DB.prepare(`SELECT id FROM users WHERE ${column} = ? LIMIT 1`)
    .bind(field === "email" ? value.toLowerCase() : value)
    .first();
  return json({ ok: true, available: !row });
}

const LISTING_CATEGORIES = ["인스타그램", "유튜브", "틱톡", "게임", "기타"];
const CONTENT_CATEGORIES = ["인스타그램", "유튜브", "틱톡"];

function publicListing(row) {
  return {
    id: row.id,
    type: row.type,
    category: row.category,
    game: row.platform || "",
    content: row.content || "",
    followers: Number(row.followers) || 0,
    title: row.title,
    price: row.price,
    description: row.description,
    nickname: row.nickname,
    created_at: row.created_at,
  };
}

function validateListing(body) {
  const errors = {};
  const type = body.type === "buy" ? "buy" : body.type === "sell" ? "sell" : "";
  const category = String(body.category || "").trim();
  const game = String(body.game || "").trim();
  const content = String(body.content || "").trim();
  const followers = Number(body.followers);
  const hasFollowers = body.followers !== undefined && body.followers !== null && body.followers !== "";
  const title = String(body.title || "").trim();
  const price = Number(body.price);
  const description = String(body.description || "").trim();

  if (!type) errors.type = "잘못된 요청입니다.";
  if (!category) errors.category = "계정 종류를 선택해 주세요.";
  else if (!LISTING_CATEGORIES.includes(category)) errors.category = "계정 종류를 다시 선택해 주세요.";

  if (category === "게임") {
    if (!game) errors.game = "게임 이름을 입력해 주세요.";
    else if (game.length > 40) errors.game = "게임 이름은 40자 이하로 입력해 주세요.";
  }

  if (CONTENT_CATEGORIES.includes(category)) {
    if (!content) errors.content = "콘텐츠 분야를 입력해 주세요.";
    else if (content.length > 40) errors.content = "콘텐츠 분야는 40자 이하로 입력해 주세요.";
    if (!hasFollowers) errors.followers = "구독자·팔로워 수를 입력해 주세요.";
    else if (!Number.isInteger(followers) || followers < 0 || followers > 1000000000)
      errors.followers = "구독자·팔로워 수는 0 이상 10억 이하의 숫자로 입력해 주세요.";
  }

  if (!title) errors.title = "제목을 입력해 주세요.";
  else if (title.length < 2 || title.length > 60) errors.title = "제목은 2~60자로 입력해 주세요.";

  if (!body.price && body.price !== 0) errors.price = "희망 가격을 입력해 주세요.";
  else if (!Number.isInteger(price) || price < 1000 || price > 1000000000)
    errors.price = "가격은 1,000원 이상 10억 원 이하로 입력해 주세요.";

  if (!description) errors.description = "설명을 입력해 주세요.";
  else if (description.length < 10 || description.length > 1000)
    errors.description = "설명은 10~1,000자로 입력해 주세요.";

  return {
    errors,
    values: {
      type,
      category,
      platform: category === "게임" ? game : "",
      content: CONTENT_CATEGORIES.includes(category) ? content : "",
      followers: CONTENT_CATEGORIES.includes(category) ? followers : 0,
      title,
      price,
      description,
    },
  };
}

async function handleListingCreate(request, env) {
  const user = await getSessionUser(request, env);
  if (!user) return fail(401, "로그인이 필요합니다.");

  const body = await request.json().catch(() => null);
  if (!body) return fail(400, "잘못된 요청입니다.");

  const { errors, values } = validateListing(body);
  if (Object.keys(errors).length) {
    return fail(400, "입력한 내용을 확인해 주세요.", errors);
  }

  const result = await env.DB.prepare(
    `INSERT INTO listings (user_id, type, category, platform, content, followers, title, price, description)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      user.id,
      values.type,
      values.category,
      values.platform,
      values.content,
      values.followers,
      values.title,
      values.price,
      values.description
    )
    .run();

  const row = await env.DB.prepare(
    `SELECT l.id, l.type, l.category, l.platform, l.content, l.followers, l.title, l.price, l.description, l.created_at, u.nickname
     FROM listings l JOIN users u ON u.id = l.user_id WHERE l.id = ?`
  )
    .bind(result.meta.last_row_id)
    .first();

  return json({ ok: true, listing: publicListing(row) }, 201);
}

async function handleListingList(url, env) {
  const type = url.searchParams.get("type") || "";
  if (!["sell", "buy"].includes(type)) return fail(400, "잘못된 요청입니다.");
  const rawLimit = Number(url.searchParams.get("limit"));
  const limit = Number.isInteger(rawLimit) ? Math.min(Math.max(rawLimit, 1), 30) : 12;

  const rows = await env.DB.prepare(
    `SELECT l.id, l.type, l.category, l.platform, l.content, l.followers, l.title, l.price, l.description, l.created_at, u.nickname
     FROM listings l JOIN users u ON u.id = l.user_id
     WHERE l.type = ? ORDER BY l.id DESC LIMIT ?`
  )
    .bind(type, limit)
    .all();

  return json({ ok: true, listings: rows.results.map(publicListing) });
}

async function handleMyListingList(request, env) {
  const user = await getSessionUser(request, env);
  if (!user) return fail(401, "로그인이 필요합니다.");

  const rows = await env.DB.prepare(
    `SELECT l.id, l.type, l.category, l.platform, l.content, l.followers, l.title, l.price, l.description, l.created_at, u.nickname
     FROM listings l JOIN users u ON u.id = l.user_id
     WHERE l.user_id = ? ORDER BY l.id DESC LIMIT 100`
  )
    .bind(user.id)
    .all();

  const listings = rows.results.map(publicListing);
  const counts = {
    total: listings.length,
    sell: listings.filter((item) => item.type === "sell").length,
    buy: listings.filter((item) => item.type === "buy").length,
  };

  return json({ ok: true, listings, counts });
}

async function handleMyListingDelete(request, env) {
  const user = await getSessionUser(request, env);
  if (!user) return fail(401, "로그인이 필요합니다.");

  const body = await request.json().catch(() => null);
  const id = Number(body && body.id);
  if (!Number.isInteger(id) || id <= 0) return fail(400, "잘못된 요청입니다.");

  const row = await env.DB.prepare("SELECT id FROM listings WHERE id = ? AND user_id = ?")
    .bind(id, user.id)
    .first();
  if (!row) return fail(404, "글을 찾을 수 없습니다.");

  await env.DB.prepare("DELETE FROM listings WHERE id = ?").bind(id).run();
  return json({ ok: true });
}

async function handleAdminUsers(request, env) {
  const user = await getSessionUser(request, env);
  if (!user) return fail(401, "로그인이 필요합니다.");
  if (!user.is_admin) return fail(403, "관리자 권한이 없습니다.");

  const users = await env.DB.prepare(
    "SELECT id, username, email, nickname, name, is_admin, created_at FROM users ORDER BY id DESC LIMIT 200"
  ).all();
  const stats = await env.DB.prepare(
    `SELECT COUNT(*) AS total,
            COALESCE(SUM(is_admin), 0) AS admins,
            COALESCE(SUM(CASE WHEN date(created_at) = date('now') THEN 1 ELSE 0 END), 0) AS today
     FROM users`
  ).first();

  return json({
    ok: true,
    users: users.results.map(publicUser),
    stats: { total: stats.total, admins: stats.admins, today: stats.today },
  });
}

async function handleAdminDelete(request, env) {
  const user = await getSessionUser(request, env);
  if (!user) return fail(401, "로그인이 필요합니다.");
  if (!user.is_admin) return fail(403, "관리자 권한이 없습니다.");

  const body = await request.json().catch(() => null);
  const id = Number(body && body.id);
  if (!Number.isInteger(id) || id <= 0) return fail(400, "잘못된 요청입니다.");

  const target = await env.DB.prepare("SELECT id FROM users WHERE id = ?").bind(id).first();
  if (!target) return fail(404, "회원을 찾을 수 없습니다.");

  await env.DB.batch([
    env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(id),
    env.DB.prepare("DELETE FROM users WHERE id = ?").bind(id),
  ]);
  return json({ ok: true });
}

async function handleApi(request, env, url) {
  const { pathname } = url;
  const method = request.method.toUpperCase();

  if (method === "POST") {
    const origin = request.headers.get("origin");
    if (origin && origin !== url.origin) return fail(403, "허용되지 않은 요청입니다.");
  }

  if (pathname === "/api/auth/send-code" && method === "POST") return handleSendCode(request, env);
  if (pathname === "/api/auth/verify-code" && method === "POST") return handleVerifyCode(request, env);
  if (pathname === "/api/auth/signup" && method === "POST") return handleSignup(request, env);
  if (pathname === "/api/auth/login" && method === "POST") return handleLogin(request, env);
  if (pathname === "/api/auth/logout" && method === "POST") return handleLogout(request, env);
  if (pathname === "/api/auth/me" && method === "GET") {
    const user = await getSessionUser(request, env);
    if (!user) return fail(401, "로그인이 필요합니다.");
    return json({ ok: true, user: publicUser(user) });
  }
  if (pathname === "/api/check" && method === "GET") return handleCheck(url, env);
  if (pathname === "/api/listings" && method === "GET") return handleListingList(url, env);
  if (pathname === "/api/listings" && method === "POST") return handleListingCreate(request, env);
  if (pathname === "/api/my/listings" && method === "GET") return handleMyListingList(request, env);
  if (pathname === "/api/my/listings/delete" && method === "POST") return handleMyListingDelete(request, env);
  if (pathname === "/api/admin/users" && method === "GET") return handleAdminUsers(request, env);
  if (pathname === "/api/admin/users/delete" && method === "POST") return handleAdminDelete(request, env);

  return fail(404, "찾을 수 없는 요청입니다.");
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname.startsWith("/api/")) {
      try {
        await ensureSchema(env);
        return await handleApi(request, env, url);
      } catch (error) {
        console.error("api error", error);
        return fail(500, "서버 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.");
      }
    }

    return env.ASSETS.fetch(request);
  },
};
