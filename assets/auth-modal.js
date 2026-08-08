// SearchYourParty — modal de inicio de sesión / registro (Supabase)

function isValidEmail(v) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v); }

function closeAuthModal() {
  const overlay = document.querySelector(".signup-overlay");
  if (overlay) overlay.remove();
}

async function refreshNavAvatar() {
  const avatarEl = document.querySelector("#navAvatar");
  window.dispatchEvent(new Event("syp:authchange"));
  if (!avatarEl) return;
  const user = await getCurrentUser();
  if (user) {
    const initials = ((user.nombre?.[0] || "") + (user.apellidos?.[0] || "")).toUpperCase() || "U";
    avatarEl.innerHTML = user.avatar_url
      ? `<img src="${user.avatar_url}" alt="${user.nombre || ''}" style="width:100%;height:100%;object-fit:cover;border-radius:50%;">`
      : `<span style="font-size:12px;font-weight:700;">${initials}</span>`;
    avatarEl.setAttribute("href", "perfil.html");
    avatarEl.onclick = null;
  } else {
    avatarEl.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 4-6 8-6s8 2 8 6"/></svg>`;
    avatarEl.setAttribute("href", "#");
    avatarEl.onclick = (e) => { e.preventDefault(); openAuthModal("login"); };
  }
}

function openAuthModal(initialTab) {
  if (document.querySelector(".signup-overlay")) return;

  if (!supabaseReady()) {
    alert("La conexión con la base de datos todavía no está configurada. Falta añadir SUPABASE_URL y SUPABASE_ANON_KEY en assets/auth.js — mira las instrucciones que te dejó Claude.");
    return;
  }

  const overlay = document.createElement("div");
  overlay.className = "signup-overlay";
  overlay.innerHTML = `
    <div class="signup-modal" role="dialog" aria-modal="true">
      <button type="button" class="signup-close" id="authCloseBtn" aria-label="Cerrar">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12" stroke-linecap="round"/></svg>
      </button>
      <div class="auth-tabs">
        <button type="button" class="auth-tab" data-tab="login">Iniciar sesión</button>
        <button type="button" class="auth-tab" data-tab="register">Regístrate</button>
      </div>
      <div id="authTabContent"></div>
    </div>
  `;
  document.body.appendChild(overlay);
  overlay.addEventListener("click", (e) => { if (e.target === overlay) closeAuthModal(); });
  overlay.querySelector("#authCloseBtn").addEventListener("click", closeAuthModal);
  overlay.querySelectorAll(".auth-tab").forEach(btn => {
    btn.addEventListener("click", () => renderAuthTab(btn.dataset.tab));
  });

  renderAuthTab(initialTab || "login");
}

function setActiveTab(tab) {
  document.querySelectorAll(".auth-tab").forEach(b => b.classList.toggle("active", b.dataset.tab === tab));
}

function setButtonLoading(btn, loading, label) {
  btn.disabled = loading;
  btn.textContent = loading ? "Un momento…" : label;
}

function renderAuthTab(tab) {
  setActiveTab(tab);
  const content = document.querySelector("#authTabContent");
  if (tab === "login") {
    content.innerHTML = `
      <h3>Bienvenido de nuevo</h3>
      <p class="signup-sub">Inicia sesión para ver tu perfil y tus discotecas favoritas.</p>
      <form id="loginForm" novalidate>
        <div class="signup-field" data-field="email">
          <label for="loginEmail">Email</label>
          <input type="email" id="loginEmail" placeholder="tu@email.com" required>
          <span class="signup-error">Introduce un email válido.</span>
        </div>
        <div class="signup-field" data-field="password">
          <label for="loginPassword">Contraseña</label>
          <input type="password" id="loginPassword" placeholder="••••••••" required>
          <span class="signup-error">Introduce tu contraseña.</span>
        </div>
        <p class="auth-form-error" id="loginFormError"></p>
        <div class="signup-actions">
          <button type="submit" class="btn btn-primary">Entrar</button>
        </div>
      </form>
    `;
    content.querySelector("#loginForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const email = content.querySelector("#loginEmail").value.trim();
      const password = content.querySelector("#loginPassword").value;
      const errorEl = content.querySelector("#loginFormError");
      const btn = content.querySelector("button[type=submit]");
      errorEl.textContent = "";
      if (!isValidEmail(email) || !password) {
        errorEl.textContent = "Revisa el email y la contraseña.";
        return;
      }
      setButtonLoading(btn, true, "Entrar");
      const result = await loginAccount(email, password);
      setButtonLoading(btn, false, "Entrar");
      if (!result.ok) { errorEl.textContent = result.error; return; }
      await refreshNavAvatar();
      closeAuthModal();
    });
  } else {
    content.innerHTML = `
      <h3>Crea tu cuenta</h3>
      <p class="signup-sub">Guarda tus discotecas favoritas y entérate antes de fiestas y entradas especiales.</p>
      <form id="registerForm" novalidate>
        <div class="signup-field" data-field="nombre">
          <label for="regNombre">Nombre</label>
          <input type="text" id="regNombre" required>
          <span class="signup-error">Introduce tu nombre.</span>
        </div>
        <div class="signup-field" data-field="apellidos">
          <label for="regApellidos">Apellidos</label>
          <input type="text" id="regApellidos" required>
          <span class="signup-error">Introduce tus apellidos.</span>
        </div>
        <div class="signup-field" data-field="birthdate">
          <label for="regBirthdate">Fecha de nacimiento</label>
          <input type="date" id="regBirthdate" required>
          <span class="signup-error">Introduce tu fecha de nacimiento.</span>
        </div>
        <div class="signup-field" data-field="email">
          <label for="regEmail">Email</label>
          <input type="email" id="regEmail" placeholder="tu@email.com" required>
          <span class="signup-error">Introduce un email válido.</span>
        </div>
        <div class="signup-field" data-field="password">
          <label for="regPassword">Contraseña</label>
          <input type="password" id="regPassword" placeholder="Mínimo 6 caracteres" required>
          <span class="signup-error">Mínimo 6 caracteres.</span>
        </div>

        <label class="signup-consent">
          <input type="checkbox" id="regConsent" required>
          <span>Acepto que SearchYourParty use estos datos para enviarme información sobre entradas y eventos, según la <a href="privacidad.html" target="_blank">política de privacidad</a>. Puedo darme de baja cuando quiera.</span>
        </label>

        <p class="auth-form-error" id="registerFormError"></p>
        <div class="signup-actions">
          <button type="submit" class="btn btn-primary">Crear cuenta</button>
        </div>
      </form>
    `;
    content.querySelector("#registerForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const nombre = content.querySelector("#regNombre").value.trim();
      const apellidos = content.querySelector("#regApellidos").value.trim();
      const birthdate = content.querySelector("#regBirthdate").value;
      const email = content.querySelector("#regEmail").value.trim();
      const password = content.querySelector("#regPassword").value;
      const consent = content.querySelector("#regConsent").checked;
      const errorEl = content.querySelector("#registerFormError");
      const btn = content.querySelector("button[type=submit]");
      errorEl.textContent = "";

      let valid = true;
      const setInvalid = (field, isInvalid) => {
        const el = content.querySelector(`[data-field="${field}"]`);
        el.classList.toggle("invalid", isInvalid);
        if (isInvalid) valid = false;
      };
      setInvalid("nombre", !nombre);
      setInvalid("apellidos", !apellidos);
      setInvalid("birthdate", !birthdate);
      setInvalid("email", !isValidEmail(email));
      setInvalid("password", password.length < 6);

      if (!consent) {
        errorEl.textContent = "Necesitamos que aceptes la casilla de comunicaciones para crear la cuenta.";
        valid = false;
      }
      if (!valid) return;

      setButtonLoading(btn, true, "Crear cuenta");
      const result = await registerAccount({ nombre, apellidos, birthdate, email, password, consent });
      setButtonLoading(btn, false, "Crear cuenta");
      if (!result.ok) { errorEl.textContent = result.error; return; }

      await refreshNavAvatar();
      closeAuthModal();
    });
  }
}

document.addEventListener("DOMContentLoaded", async () => {
  await refreshNavAvatar();

  // Pop-up automático al entrar (una vez, y solo si no has iniciado sesión)
  const AUTO_SEEN_KEY = "syp_auth_prompt_seen";
  const alreadyLoggedIn = !!(await getCurrentUser());
  let alreadySeen = false;
  try { alreadySeen = localStorage.getItem(AUTO_SEEN_KEY) === "1"; } catch (e) {}

  if (!alreadyLoggedIn && !alreadySeen) {
    setTimeout(() => {
      openAuthModal("register");
      try { localStorage.setItem(AUTO_SEEN_KEY, "1"); } catch (e) {}
    }, 900);
  }
});
