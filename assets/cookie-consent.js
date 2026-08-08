// SearchYourParty — aviso de almacenamiento local (no hay cookies de terceros hoy)
(function () {
  const CONSENT_KEY = "syp_cookie_consent";

  function alreadyDismissed() {
    try {
      return localStorage.getItem(CONSENT_KEY) === "1";
    } catch (e) {
      return true;
    }
  }

  function dismiss() {
    try { localStorage.setItem(CONSENT_KEY, "1"); } catch (e) {}
    const el = document.querySelector(".cookie-banner");
    if (el) el.remove();
  }

  document.addEventListener("DOMContentLoaded", () => {
    if (alreadyDismissed()) return;
    const banner = document.createElement("div");
    banner.className = "cookie-banner";
    banner.innerHTML = `
      <p>Usamos almacenamiento local solo para recordar tus favoritos en este navegador — no usamos cookies de seguimiento ni publicidad. Más info en nuestra <a href="cookies.html">política de cookies</a>.</p>
      <div class="cookie-banner-actions">
        <button class="btn btn-primary" id="cookieAccept">Entendido</button>
      </div>
    `;
    document.body.appendChild(banner);
    document.querySelector("#cookieAccept").addEventListener("click", dismiss);
  });
})();
