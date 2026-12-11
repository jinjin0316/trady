import "./register-fan.js";

const AUTH_CACHE_KEY = "trady.auth.v1";

const guestBox = document.querySelector(".auth-guest");
const userBox = document.querySelector(".auth-user");
const adminLink = document.querySelector(".admin-btn");

const loading = document.getElementById("myLoading");
const gate = document.getElementById("myGate");
const gateText = document.getElementById("myGateText");
const profile = document.getElementById("myProfile");

const nicknameEl = document.getElementById("myNickname");
const accountEl = document.getElementById("myAccount");
const avatarEl = document.getElementById("myAvatar");
const usernameEl = document.getElementById("myUsername");
const emailEl = document.getElementById("myEmail");
const nameEl = document.getElementById("myName");
const joinedEl = document.getElementById("myJoined");
const adminAction = document.getElementById("myAdmin");
const logoutButton = document.getElementById("myLogout");

function formatDate(value) {
  const text = String(value || "");
  return text.slice(0, 10).replaceAll("-", ".");
}

function showGate(message) {
  if (guestBox) guestBox.hidden = false;
  if (userBox) userBox.hidden = true;
  if (loading) loading.hidden = true;
  if (profile) profile.hidden = true;
  if (gate) gate.hidden = false;
  if (message && gateText) gateText.textContent = message;
}

function showProfile(user) {
  if (guestBox) guestBox.hidden = true;
  if (userBox) userBox.hidden = !user.is_admin;
  if (adminLink) adminLink.hidden = !user.is_admin;

  if (loading) loading.hidden = true;
  if (gate) gate.hidden = true;
  if (profile) profile.hidden = false;

  const nickname = user.nickname || "회원";
  if (nicknameEl) nicknameEl.textContent = nickname;
  if (avatarEl) avatarEl.textContent = nickname.slice(0, 1).toUpperCase();
  if (accountEl) accountEl.textContent = `${user.username || "-"} · ${user.email || "-"}`;
  if (usernameEl) usernameEl.textContent = user.username || "-";
  if (emailEl) emailEl.textContent = user.email || "-";
  if (nameEl) nameEl.textContent = user.name || "-";
  if (joinedEl) joinedEl.textContent = formatDate(user.created_at) || "-";
  if (adminAction) adminAction.hidden = !user.is_admin;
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

async function loadProfile() {
  try {
    const { response, data } = await request("/api/auth/me");
    if (!response.ok || !data || !data.user) {
      showGate();
      return;
    }
    showProfile(data.user);
  } catch {
    showGate("서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.");
  }
}

if (logoutButton) {
  logoutButton.addEventListener("click", async () => {
    logoutButton.disabled = true;
    try {
      await request("/api/auth/logout", { method: "POST" });
    } catch {
      /* ignore */
    }
    try {
      window.localStorage.removeItem(AUTH_CACHE_KEY);
    } catch {
      /* ignore */
    }
    logoutButton.disabled = false;
    showGate("로그아웃되었습니다. 다시 이용하려면 로그인해 주세요.");
  });
}

loadProfile();
