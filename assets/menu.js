// SearchYourParty — menú hamburguesa compartido
function initMobileMenu() {
  const toggle = document.querySelector("#menuToggle");
  const overlay = document.querySelector("#mobileMenuOverlay");
  const menu = document.querySelector("#mobileMenu");
  const closeBtn = document.querySelector("#mobileMenuClose");
  if (!toggle || !menu) return;

  function open() {
    overlay.classList.add("open");
    menu.classList.add("open");
  }
  function close() {
    overlay.classList.remove("open");
    menu.classList.remove("open");
  }
  toggle.addEventListener("click", open);
  closeBtn?.addEventListener("click", close);
  overlay?.addEventListener("click", close);
  menu.querySelectorAll("a").forEach(a => a.addEventListener("click", close));
}
document.addEventListener("DOMContentLoaded", initMobileMenu);
