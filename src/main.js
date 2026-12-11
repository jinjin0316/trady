import "./auth.css";
import "./register-fan.js";

/* ---------- Header menu ---------- */

const menuButton = document.querySelector(".menu-btn");
const menuPanel = document.getElementById("menuPanel");

function setMenu(open) {
  if (!menuButton || !menuPanel) return;
  menuButton.setAttribute("aria-expanded", String(open));
  menuButton.classList.toggle("is-active", open);
  menuPanel.hidden = !open;
}

if (menuButton && menuPanel) {
  menuButton.addEventListener("click", (event) => {
    event.stopPropagation();
    setMenu(menuPanel.hidden);
  });

  document.addEventListener("click", (event) => {
    if (menuPanel.hidden) return;
    if (!menuPanel.contains(event.target)) setMenu(false);
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") setMenu(false);
  });

  menuPanel.addEventListener("click", (event) => {
    if (event.target instanceof HTMLAnchorElement) setMenu(false);
  });
}

/* ---------- Logo reload ---------- */

const brandLink = document.querySelector(".brand");
const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

if (brandLink) {
  brandLink.addEventListener("click", (event) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();

    if (prefersReducedMotion.matches || brandLink.classList.contains("is-tumbling")) {
      window.location.href = "/";
      return;
    }

    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    brandLink.classList.add("is-tumbling");
    window.scrollTo({ top: 0, behavior: "smooth" });

    window.setTimeout(() => {
      window.scrollTo(0, 0);
      window.location.href = "/";
    }, 620);
  });
}

/* ---------- Auth state ---------- */

const guestBox = document.querySelector(".auth-guest");
const userBox = document.querySelector(".auth-user");
const adminLink = document.querySelector(".admin-btn");
const AUTH_CACHE_KEY = "trady.auth.v1";

function readAuthCache() {
  try {
    const raw = window.localStorage.getItem(AUTH_CACHE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || typeof data.nickname !== "string") return null;
    return { nickname: data.nickname, is_admin: Boolean(data.is_admin) };
  } catch {
    return null;
  }
}

function writeAuthCache(user) {
  try {
    if (user) {
      window.localStorage.setItem(
        AUTH_CACHE_KEY,
        JSON.stringify({ nickname: user.nickname, is_admin: Boolean(user.is_admin) })
      );
    } else {
      window.localStorage.removeItem(AUTH_CACHE_KEY);
    }
  } catch {
    /* ignore */
  }
}

function nextPath() {
  const value = new URLSearchParams(window.location.search).get("next");
  if (!value) return "";
  if (!value.startsWith("/") || value.startsWith("//")) return "";
  return value;
}

function applyUser(user) {
  if (!guestBox || !userBox) return;
  if (user) {
    guestBox.hidden = true;
    userBox.hidden = !user.is_admin;
    if (adminLink) adminLink.hidden = !user.is_admin;
  } else {
    guestBox.hidden = false;
    userBox.hidden = true;
    if (adminLink) adminLink.hidden = true;
  }
  writeAuthCache(user);
  setMemberHome(user);
  setMyTrade(user);
}

/* ---------- Member home ---------- */

const heroSection = document.getElementById("heroSection");
const memberHome = document.getElementById("memberHome");
const memberNickname = document.getElementById("memberNickname");
const memberSellFeed = document.getElementById("memberSellFeed");
const memberBuyFeed = document.getElementById("memberBuyFeed");
let memberFeedsLoaded = false;

function formatWon(value) {
  const price = Number(value);
  return Number.isFinite(price) ? `${price.toLocaleString("ko-KR")}원` : "";
}

function renderMemberFeed(container, listings, emptyText) {
  if (!container) return;
  container.replaceChildren();

  if (!listings.length) {
    const empty = document.createElement("p");
    empty.className = "member-empty";
    empty.textContent = emptyText;
    container.append(empty);
    return;
  }

  listings.forEach((listing) => {
    const link = document.createElement("a");
    link.className = "member-item";
    link.href = listing.type === "buy" ? "/buy" : "/sell";

    const text = document.createElement("span");
    text.className = "member-item-text";

    const title = document.createElement("span");
    title.className = "member-item-title";
    title.textContent = listing.title;

    const tag = document.createElement("span");
    tag.className = "member-item-tag";
    tag.textContent = [listing.category, listing.game || listing.content].filter(Boolean).join(" · ");

    text.append(title, tag);

    const price = document.createElement("span");
    price.className = "member-item-price";
    price.textContent = formatWon(listing.price);

    link.append(text, price);
    container.append(link);
  });
}

async function loadMemberFeeds() {
  const load = async (type) => {
    try {
      const response = await fetch(`/api/listings?type=${type}&limit=4`, {
        headers: { accept: "application/json" },
      });
      const data = await response.json().catch(() => null);
      return data && Array.isArray(data.listings) ? data.listings : [];
    } catch {
      return [];
    }
  };

  const [sell, buy] = await Promise.all([load("sell"), load("buy")]);
  renderMemberFeed(memberSellFeed, sell, "아직 올라온 판매 글이 없습니다.");
  renderMemberFeed(memberBuyFeed, buy, "아직 올라온 구매 글이 없습니다.");
}

function setMemberHome(user) {
  const isMember = Boolean(user);
  document.documentElement.classList.toggle("is-member", isMember);
  if (heroSection) heroSection.hidden = isMember;
  if (memberHome) memberHome.hidden = !isMember;
  if (isMember && memberNickname) memberNickname.textContent = user.nickname || "회원";
  if (isMember && !memberFeedsLoaded) {
    memberFeedsLoaded = true;
    loadMemberFeeds();
  }
}

/* ---------- My trade ---------- */

const myTradeGate = document.getElementById("myTradeGate");
const myTradeBody = document.getElementById("myTradeBody");
const myTradeSummary = document.getElementById("myTradeSummary");
const myTradeList = document.getElementById("myTradeList");
const myTradeNotice = document.getElementById("myTradeNotice");
let myTradeLoaded = false;
let myTradeLoading = false;

const LISTING_TYPE_LABEL = { sell: "판매", buy: "구매" };

// 실제 글이 없을 때 화면 모양을 보여 주기 위한 예시 데이터입니다.
// 실제 글 등록·삭제 흐름이 채워지면 이 배열과 사용처를 지우면 됩니다.
const SAMPLE_MY_LISTINGS = [
  {
    id: "sample-1",
    type: "sell",
    category: "인스타그램",
    content: "뷰티",
    title: "인스타그램 1.2만 팔로워 뷰티 계정",
    price: 450000,
    created_at: "2026-12-10 10:20:00",
  },
  {
    id: "sample-2",
    type: "sell",
    category: "게임",
    game: "리그 오브 레전드",
    title: "롤 다이아 계정 판매합니다",
    price: 180000,
    created_at: "2026-12-09 18:05:00",
  },
  {
    id: "sample-3",
    type: "buy",
    category: "유튜브",
    content: "게임",
    title: "유튜브 5천 구독 게임 채널 구해요",
    price: 300000,
    created_at: "2026-12-08 09:40:00",
  },
];

function formatShortDate(value) {
  return String(value || "").slice(0, 10).replaceAll("-", ".");
}

function renderMyTrade(listings, counts, isSample) {
  if (!myTradeList) return;
  myTradeList.replaceChildren();
  if (myTradeNotice) myTradeNotice.hidden = !isSample;

  if (myTradeSummary) {
    const sell = counts ? Number(counts.sell) || 0 : 0;
    const buy = counts ? Number(counts.buy) || 0 : 0;
    myTradeSummary.textContent = `판매 ${sell}건 · 구매 ${buy}건`;
  }

  if (!listings.length) {
    const empty = document.createElement("p");
    empty.className = "member-empty";
    empty.textContent = "아직 등록한 글이 없습니다. 판매·구매 글을 등록해 보세요.";
    myTradeList.append(empty);
    return;
  }

  listings.forEach((listing) => {
    const row = document.createElement("div");
    row.className = "member-item my-trade-item";

    const text = document.createElement("div");
    text.className = "member-item-text";

    const title = document.createElement("span");
    title.className = "member-item-title";
    title.textContent = listing.title;

    const tag = document.createElement("span");
    tag.className = "member-item-tag";

    const badge = document.createElement("span");
    badge.className = "my-trade-type" + (listing.type === "buy" ? " is-buy" : "");
    badge.textContent = LISTING_TYPE_LABEL[listing.type] || "글";
    tag.append(badge);
    tag.append(
      document.createTextNode(
        [listing.category, listing.game || listing.content, formatShortDate(listing.created_at)]
          .filter(Boolean)
          .join(" · ")
      )
    );

    text.append(title, tag);

    const side = document.createElement("div");
    side.className = "my-trade-side";

    const price = document.createElement("span");
    price.className = "member-item-price";
    price.textContent = formatWon(listing.price);

    if (isSample) {
      const sampleTag = document.createElement("span");
      sampleTag.className = "my-trade-sample-tag";
      sampleTag.textContent = "예시";
      side.append(price, sampleTag);
    } else {
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "my-trade-delete";
      remove.textContent = "삭제";
      remove.addEventListener("click", () => deleteMyTrade(listing.id, remove));
      side.append(price, remove);
    }
    row.append(text, side);
    myTradeList.append(row);
  });
}

async function deleteMyTrade(id, button) {
  if (!window.confirm("이 글을 삭제할까요? 삭제한 글은 되돌릴 수 없습니다.")) return;
  const original = button.textContent;
  button.disabled = true;
  button.textContent = "삭제 중";
  try {
    const { response, data } = await request("/api/my/listings/delete", {
      method: "POST",
      body: JSON.stringify({ id }),
    });
    if (!response.ok) {
      button.disabled = false;
      button.textContent = original;
      toast((data && data.message) || "글을 삭제하지 못했습니다.");
      return;
    }
    toast("글을 삭제했습니다.");
    loadMyTrade(true);
  } catch {
    button.disabled = false;
    button.textContent = original;
    toast("서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.");
  }
}

async function loadMyTrade(force) {
  if (!myTradeList || myTradeLoading) return;
  if (myTradeLoaded && !force) return;
  myTradeLoaded = true;
  myTradeLoading = true;

  try {
    const { response, data } = await request("/api/my/listings");
    if (response.status === 401) {
      setMyTrade(null);
      return;
    }
    if (!response.ok || !data || !Array.isArray(data.listings)) {
      myTradeList.replaceChildren();
      const failed = document.createElement("p");
      failed.className = "member-empty";
      failed.textContent = "내 거래를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.";
      myTradeList.append(failed);
      return;
    }
    if (!data.listings.length) {
      renderMyTrade(SAMPLE_MY_LISTINGS, { sell: 2, buy: 1, sample: true }, true);
      return;
    }
    renderMyTrade(data.listings, data.counts, false);
  } catch {
    myTradeList.replaceChildren();
    const failed = document.createElement("p");
    failed.className = "member-empty";
    failed.textContent = "서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.";
    myTradeList.append(failed);
  } finally {
    myTradeLoading = false;
  }
}

function setMyTrade(user) {
  if (!myTradeGate && !myTradeBody) return;
  if (user) {
    if (myTradeGate) myTradeGate.hidden = true;
    if (myTradeBody) myTradeBody.hidden = false;
    loadMyTrade();
    return;
  }
  myTradeLoaded = false;
  if (myTradeNotice) myTradeNotice.hidden = true;
  if (myTradeGate) myTradeGate.hidden = false;
  if (myTradeBody) myTradeBody.hidden = true;
}

const cachedUser = readAuthCache();
if (cachedUser) applyUser(cachedUser);

const toastEl = document.getElementById("toast");
let toastTimer = null;

function toast(message) {
  if (!toastEl) return;
  toastEl.textContent = message;
  toastEl.classList.add("show");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl.classList.remove("show"), 2600);
}

async function request(path, options = {}) {
  const response = await fetch(path, {
    credentials: "same-origin",
    ...options,
    headers: options.body ? { "Content-Type": "application/json", ...(options.headers || {}) } : options.headers,
  });
  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  return { response, data };
}

async function refreshUser() {
  try {
    const { response, data } = await request("/api/auth/me");
    if (response.ok && data && data.user) applyUser(data.user);
    else applyUser(null);
  } catch {
    if (!readAuthCache()) applyUser(null);
  }
}

document.querySelectorAll("[data-logout]").forEach((button) => {
  button.addEventListener("click", async () => {
    try {
      await request("/api/auth/logout", { method: "POST" });
    } catch {
      /* ignore */
    }
    applyUser(null);
    toast("로그아웃되었습니다.");
  });
});

/* ---------- Modals ---------- */

const loginModal = document.getElementById("loginModal");
const signupModal = document.getElementById("signupModal");
const loginForm = document.getElementById("loginForm");
const signupForm = document.getElementById("signupForm");
const loginFormError = document.getElementById("loginFormError");
const signupFormError = document.getElementById("signupFormError");

function openModal(modal) {
  if (!modal) return;
  [loginModal, signupModal].forEach((item) => {
    if (item) item.hidden = true;
  });
  modal.hidden = false;
  document.body.classList.add("modal-open");
  const firstInput = modal.querySelector("input");
  if (firstInput) window.setTimeout(() => firstInput.focus(), 40);
}

function closeModal(modal) {
  if (!modal) return;
  modal.hidden = true;
  if ((!loginModal || loginModal.hidden) && (!signupModal || signupModal.hidden)) {
    document.body.classList.remove("modal-open");
  }
}

document.querySelectorAll('a[href="#login"]').forEach((link) => {
  link.addEventListener("click", (event) => {
    event.preventDefault();
    openModal(loginModal);
  });
});

document.querySelectorAll('a[href="#signup"]').forEach((link) => {
  link.addEventListener("click", (event) => {
    event.preventDefault();
    openModal(signupModal);
  });
});

[loginModal, signupModal].forEach((modal) => {
  if (!modal) return;
  modal.querySelectorAll("[data-close]").forEach((button) => {
    button.addEventListener("click", () => closeModal(modal));
  });
  modal.addEventListener("click", (event) => {
    if (event.target === modal) closeModal(modal);
  });
});

document.querySelectorAll("[data-switch]").forEach((button) => {
  button.addEventListener("click", () => {
    openModal(button.dataset.switch === "signup" ? signupModal : loginModal);
  });
});

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  if (loginModal && !loginModal.hidden) closeModal(loginModal);
  if (signupModal && !signupModal.hidden) closeModal(signupModal);
});

if (window.location.hash === "#login") openModal(loginModal);
if (window.location.hash === "#signup") openModal(signupModal);

/* ---------- Field helpers ---------- */

const signupInputs = {
  username: document.getElementById("signupUsername"),
  email: document.getElementById("signupEmail"),
  nickname: document.getElementById("signupNickname"),
  name: document.getElementById("signupName"),
  password: document.getElementById("signupPassword"),
  passwordConfirm: document.getElementById("signupPasswordConfirm"),
};

function fieldWrap(input) {
  return input ? input.closest(".field") : null;
}

function clearFieldNote(input) {
  const wrap = fieldWrap(input);
  const note = wrap ? wrap.querySelector(".field-note") : null;
  if (note) {
    note.className = "field-note";
    note.textContent = "";
  }
}

function clearFieldState(input) {
  const wrap = fieldWrap(input);
  if (!wrap) return;
  wrap.classList.remove("is-invalid");
  const error = wrap.querySelector(".field-error");
  if (error) error.textContent = "";
  input.removeAttribute("aria-invalid");
  clearFieldNote(input);
}

function setFieldError(input, message) {
  const wrap = fieldWrap(input);
  if (!wrap) return;
  wrap.classList.add("is-invalid");
  const error = wrap.querySelector(".field-error");
  if (error) error.textContent = message;
  input.setAttribute("aria-invalid", "true");
}

function setFieldNote(input, message, kind) {
  const wrap = fieldWrap(input);
  const note = wrap ? wrap.querySelector(".field-note") : null;
  if (!note) return;
  note.className = "field-note " + kind;
  note.textContent = message;
}

function setFormError(element, message) {
  if (!element) return;
  element.textContent = message || "";
  element.hidden = !message;
}

function clearGroupErrors(form) {
  form.querySelectorAll(".field").forEach((wrap) => {
    wrap.classList.remove("is-invalid");
    const error = wrap.querySelector(".field-error");
    if (error) error.textContent = "";
    const note = wrap.querySelector(".field-note");
    if (note) {
      note.className = "field-note";
      note.textContent = "";
    }
    wrap.querySelectorAll("input").forEach((input) => input.removeAttribute("aria-invalid"));
  });
}

document.querySelectorAll("#loginForm input, #signupForm input").forEach((input) => {
  input.addEventListener("input", () => {
    clearFieldState(input);
    const form = input.closest("form");
    const errorBox = form && form.querySelector(".form-error");
    if (errorBox) setFormError(errorBox, "");
  });
});

/* ---------- Validation ---------- */

const USERNAME_RE = /^[A-Za-z0-9_]{4,24}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const NICKNAME_RE = /^[A-Za-z0-9가-힣_-]{2,24}$/;

const validators = {
  username() {
    const value = signupInputs.username.value.trim();
    if (!value) return "아이디를 입력해 주세요.";
    if (!USERNAME_RE.test(value)) return "아이디는 영문, 숫자, 밑줄 4~24자로 입력해 주세요.";
    return "";
  },
  email() {
    const value = signupInputs.email.value.trim();
    if (!value) return "이메일을 입력해 주세요.";
    if (!EMAIL_RE.test(value) || value.length > 120) return "올바른 이메일 주소를 입력해 주세요.";
    return "";
  },
  nickname() {
    const value = signupInputs.nickname.value.trim();
    if (!value) return "닉네임을 입력해 주세요.";
    if (!NICKNAME_RE.test(value)) return "닉네임은 문자, 숫자, 밑줄, 하이픈 2~24자로 입력해 주세요.";
    return "";
  },
  name() {
    const value = signupInputs.name.value.trim();
    if (!value) return "이름을 입력해 주세요.";
    if (value.length > 40) return "이름은 40자 이하로 입력해 주세요.";
    return "";
  },
  password() {
    const value = signupInputs.password.value;
    if (!value) return "비밀번호를 입력해 주세요.";
    if (value.length < 6 || value.length > 128 || !/[A-Za-z]/.test(value) || !/[0-9]/.test(value)) {
      return "비밀번호는 영문과 숫자를 포함한 6~128자로 입력해 주세요.";
    }
    return "";
  },
  passwordConfirm() {
    const value = signupInputs.passwordConfirm.value;
    if (!value) return "비밀번호를 한 번 더 입력해 주세요.";
    if (value !== signupInputs.password.value) return "비밀번호가 일치하지 않습니다.";
    return "";
  },
};

function isBlankMessage(message) {
  return message.includes("입력해 주세요") || message.includes("입력해 주세요");
}

/* ---------- Duplicate checks ---------- */

const checkLabels = {
  username: { available: "사용 가능한 아이디입니다.", taken: "이미 사용 중인 아이디입니다." },
  email: { available: "사용 가능한 이메일입니다.", taken: "이미 가입된 이메일입니다." },
  nickname: { available: "사용 가능한 닉네임입니다.", taken: "이미 사용 중인 닉네임입니다." },
};

document.querySelectorAll("[data-check]").forEach((button) => {
  button.addEventListener("click", async () => {
    const field = button.dataset.check;
    const input = signupInputs[field];
    if (!input) return;
    clearFieldState(input);

    const message = validators[field]();
    if (message) {
      setFieldError(input, message);
      input.focus();
      return;
    }

    const original = button.textContent;
    button.disabled = true;
    button.textContent = "확인 중";
    try {
      const value = input.value.trim();
      const { response, data } = await request(
        `/api/check?field=${encodeURIComponent(field)}&value=${encodeURIComponent(value)}`
      );
      if (!response.ok || !data) {
        setFieldNote(input, "확인에 실패했습니다. 잠시 후 다시 시도해 주세요.", "bad");
        return;
      }
      if (data.available) {
        setFieldNote(input, checkLabels[field].available, "ok");
      } else {
        setFieldError(input, checkLabels[field].taken);
      }
    } catch {
      setFieldNote(input, "확인에 실패했습니다. 잠시 후 다시 시도해 주세요.", "bad");
    } finally {
      button.disabled = false;
      button.textContent = original;
    }
  });
});

/* ---------- Email verification ---------- */

const sendCodeButton = document.querySelector("[data-send-code]");
const verifyCodeButton = document.querySelector("[data-verify-code]");
const signupCodeRow = document.getElementById("signupCodeRow");
const signupCodeInput = document.getElementById("signupCode");
const sendCodeLabel = sendCodeButton ? "인증코드 보내기" : "";
let verifiedEmail = "";
let cooldownTimer = null;

function stopCooldown() {
  window.clearInterval(cooldownTimer);
  cooldownTimer = null;
  if (sendCodeButton) {
    sendCodeButton.disabled = false;
    sendCodeButton.textContent = "인증코드 보내기";
  }
}

function startCooldown(seconds) {
  if (!sendCodeButton) return;
  window.clearInterval(cooldownTimer);
  let left = seconds;
  sendCodeButton.disabled = true;
  sendCodeButton.textContent = `${left}초 후 재전송`;
  cooldownTimer = window.setInterval(() => {
    left -= 1;
    if (left <= 0) {
      window.clearInterval(cooldownTimer);
      cooldownTimer = null;
      sendCodeButton.disabled = false;
      sendCodeButton.textContent = "인증코드 다시 보내기";
      return;
    }
    sendCodeButton.textContent = `${left}초 후 재전송`;
  }, 1000);
}

function resetVerification() {
  verifiedEmail = "";
  if (signupCodeRow) signupCodeRow.hidden = true;
  if (signupCodeInput) {
    signupCodeInput.value = "";
    signupCodeInput.readOnly = false;
  }
  if (verifyCodeButton) {
    verifyCodeButton.disabled = false;
    verifyCodeButton.textContent = "인증 확인";
  }
  stopCooldown();
}

if (sendCodeButton && signupCodeRow && signupCodeInput) {
  sendCodeButton.addEventListener("click", async () => {
    const input = signupInputs.email;
    clearFieldState(input);
    const message = validators.email();
    if (message) {
      setFieldError(input, message);
      input.focus();
      return;
    }

    const email = input.value.trim().toLowerCase();
    sendCodeButton.disabled = true;
    sendCodeButton.textContent = "보내는 중";
    try {
      const { response, data } = await request("/api/auth/send-code", {
        method: "POST",
        body: JSON.stringify({ email }),
      });

      if (!response.ok) {
        const text = (data && data.message) || "인증코드를 보내지 못했습니다. 잠시 후 다시 시도해 주세요.";
        const detail = data && data.detail ? ` (${data.detail})` : "";
        setFieldNote(input, text + detail, "bad");
        sendCodeButton.disabled = false;
        sendCodeButton.textContent = sendCodeLabel;
        return;
      }

      signupCodeRow.hidden = false;
      signupCodeInput.value = "";
      signupCodeInput.readOnly = false;
      if (verifyCodeButton) {
        verifyCodeButton.disabled = false;
        verifyCodeButton.textContent = "인증 확인";
      }
      verifiedEmail = "";
      setFieldNote(input, "인증코드를 보냈습니다. 메일함에서 6자리 코드를 확인해 주세요.", "ok");
      startCooldown((data && data.cooldown) || 60);
      signupCodeInput.focus();
    } catch {
      setFieldNote(input, "서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.", "bad");
      sendCodeButton.disabled = false;
      sendCodeButton.textContent = sendCodeLabel;
    }
  });
}

if (verifyCodeButton && signupCodeInput) {
  verifyCodeButton.addEventListener("click", async () => {
    const input = signupInputs.email;
    const email = input.value.trim().toLowerCase();
    const code = signupCodeInput.value.trim();
    if (!code) {
      setFieldNote(input, "인증코드를 입력해 주세요.", "bad");
      signupCodeInput.focus();
      return;
    }

    verifyCodeButton.disabled = true;
    verifyCodeButton.textContent = "확인 중";
    try {
      const { response, data } = await request("/api/auth/verify-code", {
        method: "POST",
        body: JSON.stringify({ email, code }),
      });

      if (!response.ok) {
        const text = (data && data.message) || "인증코드를 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.";
        setFieldNote(input, text, "bad");
        verifyCodeButton.disabled = false;
        verifyCodeButton.textContent = "인증 확인";
        return;
      }

      verifiedEmail = email;
      setFieldNote(input, "이메일 인증이 완료되었습니다.", "ok");
      signupCodeInput.readOnly = true;
      verifyCodeButton.textContent = "인증 완료";
      verifyCodeButton.disabled = true;
    } catch {
      setFieldNote(input, "서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.", "bad");
      verifyCodeButton.disabled = false;
      verifyCodeButton.textContent = "인증 확인";
    }
  });
}

if (signupInputs.email && signupCodeRow) {
  signupInputs.email.addEventListener("input", () => {
    if (!verifiedEmail) return;
    if (signupInputs.email.value.trim().toLowerCase() !== verifiedEmail) resetVerification();
  });
}

/* ---------- Sign up ---------- */

if (signupForm) {
  signupForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    setFormError(signupFormError, "");
    clearGroupErrors(signupForm);

    let firstInvalid = null;
    let hasBlank = false;

    Object.keys(signupInputs).forEach((key) => {
      const input = signupInputs[key];
      const message = validators[key]();
      if (!message) return;
      setFieldError(input, message);
      if (isBlankMessage(message)) hasBlank = true;
      if (!firstInvalid) firstInvalid = input;
    });

    if (firstInvalid) {
      setFormError(
        signupFormError,
        hasBlank ? "모든 항목을 입력해 주세요." : "입력한 내용을 확인해 주세요."
      );
      firstInvalid.focus();
      return;
    }

    const emailValue = signupInputs.email.value.trim().toLowerCase();
    if (!verifiedEmail || verifiedEmail !== emailValue) {
      setFieldNote(signupInputs.email, "이메일 인증을 완료해 주세요.", "bad");
      setFormError(signupFormError, "이메일 인증을 완료해 주세요.");
      signupInputs.email.focus();
      return;
    }

    const submit = signupForm.querySelector(".submit-btn");
    submit.disabled = true;
    submit.textContent = "가입 중...";

    try {
      const { response, data } = await request("/api/auth/signup", {
        method: "POST",
        body: JSON.stringify({
          username: signupInputs.username.value.trim(),
          email: signupInputs.email.value.trim(),
          nickname: signupInputs.nickname.value.trim(),
          name: signupInputs.name.value.trim(),
          password: signupInputs.password.value,
          passwordConfirm: signupInputs.passwordConfirm.value,
          code: signupCodeInput ? signupCodeInput.value.trim() : "",
        }),
      });

      if (!response.ok) {
        if (data && data.fields) {
          Object.keys(data.fields).forEach((key) => {
            if (signupInputs[key]) setFieldError(signupInputs[key], data.fields[key]);
          });
          const firstKey = Object.keys(data.fields)[0];
          if (signupInputs[firstKey]) signupInputs[firstKey].focus();
        }
        setFormError(signupFormError, (data && data.message) || "회원가입에 실패했습니다.");
        return;
      }

      applyUser(data.user);
      signupForm.reset();
      resetVerification();
      closeModal(signupModal);
      toast("회원가입이 완료되었습니다.");

      if (data.user.is_admin) {
        window.setTimeout(() => {
          window.location.href = "/admin";
        }, 500);
      } else if (nextPath()) {
        window.setTimeout(() => {
          window.location.href = nextPath();
        }, 500);
      }
    } catch {
      setFormError(signupFormError, "서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      submit.disabled = false;
      submit.textContent = "회원가입";
    }
  });
}

/* ---------- Log in ---------- */

if (loginForm) {
  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    setFormError(loginFormError, "");
    clearGroupErrors(loginForm);

    const identifier = document.getElementById("loginIdentifier");
    const password = document.getElementById("loginPassword");
    let firstInvalid = null;

    if (!identifier.value.trim()) {
      setFieldError(identifier, "아이디 또는 이메일을 입력해 주세요.");
      firstInvalid = identifier;
    }
    if (!password.value) {
      setFieldError(password, "비밀번호를 입력해 주세요.");
      firstInvalid = firstInvalid || password;
    }

    if (firstInvalid) {
      setFormError(loginFormError, "모든 항목을 입력해 주세요.");
      firstInvalid.focus();
      return;
    }

    const submit = loginForm.querySelector(".submit-btn");
    submit.disabled = true;
    submit.textContent = "로그인 중...";

    try {
      const { response, data } = await request("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({
          identifier: identifier.value.trim(),
          password: password.value,
        }),
      });

      if (!response.ok) {
        if (data && data.fields) {
          if (data.fields.identifier) setFieldError(identifier, data.fields.identifier);
          if (data.fields.password) setFieldError(password, data.fields.password);
        }
        setFormError(loginFormError, (data && data.message) || "로그인에 실패했습니다.");
        return;
      }

      applyUser(data.user);
      loginForm.reset();
      closeModal(loginModal);
      toast(data.user.is_admin ? "관리자로 로그인되었습니다." : `${data.user.nickname}님, 환영합니다.`);

      if (nextPath()) {
        window.setTimeout(() => {
          window.location.href = nextPath();
        }, 400);
      }
    } catch {
      setFormError(loginFormError, "서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      submit.disabled = false;
      submit.textContent = "로그인";
    }
  });
}

refreshUser();
