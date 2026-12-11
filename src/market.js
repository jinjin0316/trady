import "./register-fan.js";

const pageType = document.body.dataset.market === "buy" ? "buy" : "sell";
const isBuy = pageType === "buy";
const CONTENT_CATEGORIES = ["인스타그램", "유튜브", "틱톡"];

const TITLE_PLACEHOLDERS = isBuy
  ? {
      "": "예: 팔로워 1.2만 뷰티 계정 구합니다",
      "인스타그램": "예: 팔로워 1.2만 뷰티 계정 구합니다",
      "유튜브": "예: 구독자 1.2만 뷰티 채널 구합니다",
      "틱톡": "예: 팔로워 2만 댄스 계정 구합니다",
      "게임": "예: 배틀그라운드 다이아 계정 구합니다",
      "기타": "예: 앱 계정 구합니다",
    }
  : {
      "": "예: 팔로워 1.2만 뷰티 계정 판매",
      "인스타그램": "예: 팔로워 1.2만 뷰티 계정 판매",
      "유튜브": "예: 구독자 1.2만 뷰티 채널 판매",
      "틱톡": "예: 팔로워 2만 댄스 계정 판매",
      "게임": "예: 배틀그라운드 다이아 계정 판매",
      "기타": "예: 사용하던 앱 계정 판매",
    };

const DESCRIPTION_PLACEHOLDERS = isBuy
  ? {
      "": "희망 게시물 수, 레벨, 연동 상태 등을 적어 주세요.",
      "인스타그램": "희망 게시물 수, 수익 창출 활성화 여부, 연동 상태 등을 적어 주세요.",
      "유튜브": "희망 영상 수, 수익 창출 활성화 여부, 연동 상태 등을 적어 주세요.",
      "틱톡": "희망 영상 수, 수익 창출 활성화 여부, 연동 상태 등을 적어 주세요.",
      "게임": "희망 랭크, 레벨, 보유 스킨, 연동 상태 등을 적어 주세요.",
      "기타": "희망 계정 정보, 사용 기간, 연동 상태 등을 적어 주세요.",
    }
  : {
      "": "게시물 수, 레벨, 연동 상태 등을 적어 주세요.",
      "인스타그램": "게시물 수, 수익 창출 활성화 여부, 연동 상태 등을 적어 주세요.",
      "유튜브": "영상 수, 수익 창출 활성화 여부, 연동 상태 등을 적어 주세요.",
      "틱톡": "영상 수, 수익 창출 활성화 여부, 연동 상태 등을 적어 주세요.",
      "게임": "랭크, 레벨, 보유 스킨, 연동 상태 등을 적어 주세요.",
      "기타": "계정 정보, 사용 기간, 연동 상태 등을 적어 주세요.",
    };
const AUTH_CACHE_KEY = "trady.auth.v1";

const form = document.getElementById("marketForm");
const gate = document.getElementById("marketGate");
const gateMessage = document.getElementById("gateMessage");
const authLoading = document.getElementById("authLoading");
const formMessage = document.getElementById("formMessage");
const listEl = document.getElementById("listingList");
const listNote = document.getElementById("listNote");
const searchQuery = pageType === "sell" ? (new URLSearchParams(window.location.search).get("q") || "").trim() : "";
const searchInput = document.getElementById("siteSearch");
if (searchInput && searchQuery) searchInput.value = searchQuery;
const guestBox = document.querySelector(".auth-guest");
const userBox = document.querySelector(".auth-user");
const adminLink = document.querySelector(".admin-btn");
const nicknameEl = document.getElementById("authNickname");

/* ---------- Auth state ---------- */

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

function showSignedIn(user) {
  if (guestBox) guestBox.hidden = true;
  if (userBox) userBox.hidden = !user.is_admin;
  if (adminLink) adminLink.hidden = !user.is_admin;
  if (nicknameEl) nicknameEl.textContent = user.nickname || "";
  if (authLoading) authLoading.hidden = true;
  if (gate) gate.hidden = true;
  if (form) form.hidden = false;
}

function showSignedOut(message) {
  if (guestBox) guestBox.hidden = false;
  if (userBox) userBox.hidden = true;
  if (adminLink) adminLink.hidden = true;
  if (authLoading) authLoading.hidden = true;
  if (form) form.hidden = true;
  if (gate) gate.hidden = false;
  if (message && gateMessage) {
    gateMessage.textContent = message;
  }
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

async function loadSession() {
  const cached = readAuthCache();
  if (cached) showSignedIn(cached);

  try {
    const { response, data } = await request("/api/auth/me");
    if (response.ok && data && data.user) {
      showSignedIn(data.user);
      writeAuthCache(data.user);
    } else {
      writeAuthCache(null);
      showSignedOut("");
    }
  } catch {
    if (!cached) showSignedOut("");
  }
}

document.querySelectorAll("[data-logout]").forEach((button) => {
  button.addEventListener("click", async () => {
    try {
      await request("/api/auth/logout", { method: "POST" });
    } catch {
      /* ignore */
    }
    writeAuthCache(null);
    showSignedOut("로그아웃되었습니다. 다시 등록하려면 로그인해 주세요.");
  });
});

/* ---------- Validation ---------- */

const priceLabel = isBuy ? "희망 구매 가격을" : "희망 판매 가격을";

const validators = {
  category(value) {
    if (!value) return "계정 종류를 선택해 주세요.";
    return "";
  },
  game(value) {
    const category = inputOf("category");
    if (!category || category.value !== "게임") return "";
    if (!value) return "게임 이름을 입력해 주세요.";
    if (value.length > 40) return "게임 이름은 40자 이하로 입력해 주세요.";
    return "";
  },
  content(value) {
    const category = inputOf("category");
    if (!category || !CONTENT_CATEGORIES.includes(category.value)) return "";
    if (!value) return "콘텐츠 분야를 입력해 주세요.";
    if (value.length > 40) return "콘텐츠 분야는 40자 이하로 입력해 주세요.";
    return "";
  },
  followers(value) {
    const category = inputOf("category");
    if (!category || !CONTENT_CATEGORIES.includes(category.value)) return "";
    if (!value) return "구독자·팔로워 수를 입력해 주세요.";
    const number = Number(value);
    if (!Number.isInteger(number) || number < 0 || number > 1000000000) {
      return "구독자·팔로워 수는 0 이상 10억 이하의 숫자로 입력해 주세요.";
    }
    return "";
  },
  title(value) {
    if (!value) return "제목을 입력해 주세요.";
    if (value.length < 2) return "제목은 2자 이상 입력해 주세요.";
    if (value.length > 60) return "제목은 60자 이하로 입력해 주세요.";
    return "";
  },
  price(value) {
    if (!value) return `${priceLabel} 입력해 주세요.`;
    const number = Number(value);
    if (!Number.isInteger(number) || number < 1000 || number > 1000000000) {
      return "가격은 1,000원 이상 10억 원 이하로 입력해 주세요.";
    }
    return "";
  },
  description(value) {
    if (!value) return isBuy ? "희망 조건을 입력해 주세요." : "계정 설명을 입력해 주세요.";
    if (value.length < 10) return "최소 10자 이상 입력해 주세요.";
    if (value.length > 1000) return "1,000자 이하로 입력해 주세요.";
    return "";
  },
};

const fieldNames = Object.keys(validators);

function inputOf(name) {
  return form ? form.elements[name] : null;
}

function setFieldError(name, message) {
  const input = inputOf(name);
  if (!input) return;
  const field = input.closest(".m-field");
  if (!field) return;
  field.classList.toggle("has-error", Boolean(message));
  const error = field.querySelector(".m-error");
  if (error) error.textContent = message || "";
  if (message) input.setAttribute("aria-invalid", "true");
  else input.removeAttribute("aria-invalid");
}

function clearAllFieldErrors() {
  fieldNames.forEach((name) => setFieldError(name, ""));
}

function setFormMessage(message, kind) {
  if (!formMessage) return;
  formMessage.textContent = message || "";
  formMessage.className = message ? `form-msg ${kind || "bad"}` : "form-msg";
  formMessage.hidden = !message;
}

const gameField = document.getElementById("gameField");
const contentField = document.getElementById("contentField");
const followersField = document.getElementById("followersField");
const categoryInput = inputOf("category");
const gameInput = inputOf("game");
const contentInput = inputOf("content");
const followersInput = inputOf("followers");
const titleInput = inputOf("title");
const descriptionInput = inputOf("description");
const descCount = document.getElementById("descCount");

function updateDescCount() {
  if (descCount && descriptionInput) {
    descCount.textContent = descriptionInput.value.length.toLocaleString("ko-KR");
  }
}

function syncCategoryFields() {
  if (!categoryInput) return;
  const category = categoryInput.value;
  const isGame = category === "게임";
  const hasContent = CONTENT_CATEGORIES.includes(category);

  if (gameField) gameField.hidden = !isGame;
  if (contentField) contentField.hidden = !hasContent;
  if (followersField) followersField.hidden = !hasContent;
  if (!isGame && gameInput) {
    gameInput.value = "";
    setFieldError("game", "");
  }
  if (!hasContent && contentInput) {
    contentInput.value = "";
    setFieldError("content", "");
  }
  if (!hasContent && followersInput) {
    followersInput.value = "";
    setFieldError("followers", "");
  }

  if (titleInput) {
    titleInput.placeholder = TITLE_PLACEHOLDERS[category] || TITLE_PLACEHOLDERS[""];
  }
  if (descriptionInput) {
    descriptionInput.placeholder =
      DESCRIPTION_PLACEHOLDERS[category] || DESCRIPTION_PLACEHOLDERS[""];
  }
}

function readValues() {
  const values = {};
  fieldNames.forEach((name) => {
    const input = inputOf(name);
    values[name] = input ? String(input.value).trim() : "";
  });
  return values;
}

if (form) {
  if (categoryInput) categoryInput.addEventListener("change", syncCategoryFields);
  if (descriptionInput) descriptionInput.addEventListener("input", updateDescCount);
  syncCategoryFields();
  updateDescCount();

  fieldNames.forEach((name) => {
    const input = inputOf(name);
    if (!input) return;
    input.addEventListener("input", () => {
      setFieldError(name, "");
      setFormMessage("");
    });
    input.addEventListener("change", () => {
      setFieldError(name, "");
      setFormMessage("");
    });
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    setFormMessage("");
    clearAllFieldErrors();

    const values = readValues();
    let firstInvalid = null;
    let hasBlank = false;

    fieldNames.forEach((name) => {
      const message = validators[name](values[name]);
      if (!message) return;
      setFieldError(name, message);
      if (message.includes("입력해 주세요") || message.includes("선택해 주세요")) hasBlank = true;
      if (!firstInvalid) firstInvalid = inputOf(name);
    });

    if (firstInvalid) {
      setFormMessage(hasBlank ? "모든 항목을 입력해 주세요." : "입력한 내용을 확인해 주세요.");
      firstInvalid.focus();
      return;
    }

    const submit = form.querySelector(".m-submit");
    submit.disabled = true;
    submit.textContent = "등록 중...";

    try {
      const { response, data } = await request("/api/listings", {
        method: "POST",
        body: JSON.stringify({
          type: pageType,
          category: values.category,
          game: values.game,
          content: values.content,
          followers: Number(values.followers),
          title: values.title,
          price: Number(values.price),
          description: values.description,
        }),
      });

      if (!response.ok) {
        if (response.status === 401) {
          writeAuthCache(null);
          showSignedOut("로그인이 만료되었습니다. 다시 로그인해 주세요.");
          return;
        }
        if (data && data.fields) {
          Object.keys(data.fields).forEach((key) => setFieldError(key, data.fields[key]));
        }
        setFormMessage((data && data.message) || "등록에 실패했습니다. 잠시 후 다시 시도해 주세요.");
        return;
      }

      form.reset();
      clearAllFieldErrors();
      syncCategoryFields();
      updateDescCount();
      setFormMessage("등록되었습니다. 아래 목록에서 확인할 수 있습니다.", "ok");
      await loadListings();
    } catch {
      setFormMessage("서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      submit.disabled = false;
      submit.textContent = isBuy ? "구매 등록" : "판매 등록";
    }
  });
}

/* ---------- Listing list ---------- */

function formatPrice(price) {
  const value = Number(price);
  if (!Number.isFinite(value)) return "";
  return `${value.toLocaleString("ko-KR")}원`;
}

function formatDate(value) {
  const text = String(value || "");
  return text.slice(0, 10).replaceAll("-", ".");
}

function renderListings(listings, emptyMessage) {
  if (!listEl) return;
  listEl.replaceChildren();

  if (!listings.length) {
    const empty = document.createElement("p");
    empty.className = "listing-empty";
    empty.textContent =
      emptyMessage ||
      (isBuy
        ? "아직 등록된 구매 글이 없습니다. 첫 글을 남겨 보세요."
        : "아직 등록된 판매 글이 없습니다. 첫 글을 남겨 보세요.");
    listEl.append(empty);
    return;
  }

  listings.forEach((listing) => {
    const card = document.createElement("article");
    card.className = "listing-card";

    const top = document.createElement("div");
    top.className = "listing-top";

    const tag = document.createElement("span");
    tag.className = "listing-tag";
    tag.textContent = listing.category;

    const price = document.createElement("span");
    price.className = "listing-price";
    price.textContent = formatPrice(listing.price);

    top.append(tag, price);

    const title = document.createElement("h3");
    title.className = "listing-title";
    title.textContent = listing.title;

    const desc = document.createElement("p");
    desc.className = "listing-desc";
    desc.textContent = listing.description;

    const meta = document.createElement("div");
    meta.className = "listing-meta";
    const metaParts = [];
    if (listing.game || listing.content) metaParts.push(listing.game || listing.content);
    if (listing.followers > 0) {
      metaParts.push(`구독자·팔로워 ${Number(listing.followers).toLocaleString("ko-KR")}`);
    }
    metaParts.push(listing.nickname, formatDate(listing.created_at));
    metaParts.forEach((text) => {
      const span = document.createElement("span");
      span.textContent = text;
      meta.append(span);
    });

    card.append(top, title, desc, meta);
    listEl.append(card);
  });
}

async function loadListings() {
  if (!listEl) return;
  try {
    const limit = searchQuery ? 30 : 12;
    const response = await fetch(`/api/listings?type=${pageType}&limit=${limit}`, {
      headers: { accept: "application/json" },
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data || !Array.isArray(data.listings)) {
      renderListings([]);
      return;
    }

    let listings = data.listings;
    if (searchQuery) {
      const needle = searchQuery.toLowerCase();
      listings = listings.filter((listing) =>
        [listing.title, listing.category, listing.game, listing.content, listing.description]
          .join(" ")
          .toLowerCase()
          .includes(needle)
      );
      if (listNote) listNote.textContent = `‘${searchQuery}’ 검색 결과 ${listings.length}개`;
    }

    renderListings(
      listings,
      searchQuery ? `‘${searchQuery}’에 맞는 글이 없습니다.` : undefined
    );
  } catch {
    if (listEl) {
      listEl.replaceChildren();
      const error = document.createElement("p");
      error.className = "listing-empty";
      error.textContent = "목록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.";
      listEl.append(error);
    }
  }
}

loadSession();
loadListings();
