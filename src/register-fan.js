/* ---------- 하단 가운데 "등록" 버튼: 판매·구매 아이콘 팬 ---------- */

const trigger = document.querySelector("[data-register]");

if (trigger) {
  const FAN_DISTANCE = 56;

  const backdrop = document.createElement("div");
  backdrop.className = "register-fan-backdrop";
  backdrop.hidden = true;

  const fan = document.createElement("div");
  fan.className = "register-fan";
  fan.hidden = true;
  fan.innerHTML = `
    <a class="register-fan-item" href="/sell" style="--dx: -${FAN_DISTANCE}px; --dy: -${FAN_DISTANCE}px">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10.6 10.6 4H20v9.4L13.4 20z" /><circle cx="16.4" cy="7.6" r="1.3" /></svg>
      <span>판매</span>
    </a>
    <a class="register-fan-item" href="/buy" style="--dx: ${FAN_DISTANCE}px; --dy: -${FAN_DISTANCE}px">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 8h11l1 12h-13z" /><path d="M9.6 8V6.6a2.4 2.4 0 0 1 4.8 0V8" /></svg>
      <span>구매</span>
    </a>
  `;

  document.body.append(backdrop, fan);

  let closeTimer = 0;

  /* 아이콘 중심에 팬을 맞춘다 */
  function place() {
    const icon = trigger.querySelector("svg") || trigger;
    const box = icon.getBoundingClientRect();
    fan.style.left = `${box.left + box.width / 2}px`;
    fan.style.top = `${box.top + box.height / 2}px`;
  }

  function open() {
    clearTimeout(closeTimer);
    place();
    backdrop.hidden = false;
    fan.hidden = false;
    trigger.classList.add("is-open");
    trigger.setAttribute("aria-expanded", "true");
    requestAnimationFrame(() => fan.classList.add("is-open"));
  }

  function close() {
    fan.classList.remove("is-open");
    trigger.classList.remove("is-open");
    trigger.setAttribute("aria-expanded", "false");
    backdrop.hidden = true;
    clearTimeout(closeTimer);
    closeTimer = window.setTimeout(() => {
      fan.hidden = true;
    }, 220);
  }

  trigger.addEventListener("click", () => {
    if (fan.hidden || !fan.classList.contains("is-open")) open();
    else close();
  });

  backdrop.addEventListener("click", close);
  window.addEventListener("resize", close);
  window.addEventListener("scroll", close, { passive: true });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !fan.hidden) close();
  });
}
