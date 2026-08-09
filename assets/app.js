// SearchYourParty — lógica de interfaz (sin backend)

const DOW_NAMES = { 0: "DOM", 1: "LUN", 2: "MAR", 3: "MIÉ", 4: "JUE", 5: "VIE", 6: "SÁB" };

// Fecha de referencia de la demo (donde "hoy" cae dentro del rango de EVENTS)
const TODAY = (() => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; })();

// Estado del filtro de fecha: { mode: "all"|"today"|"weekend"|"week"|"date", date: "YYYY-MM-DD"|null }
const dateFilterState = { mode: "all", date: null };

function eventCardHTML(ev) {
  const venue = getVenue(ev.venueId);
  return `
    <div class="card" data-venue="${ev.venueId}">
      <div class="card-media">
        <img src="${ev.img}" alt="${ev.name}" loading="lazy">
        <span class="card-genre">${ev.genre}</span>
      </div>
      <div class="card-body">
        <h3>${ev.name}</h3>
        <p class="venue">${venue.name} · ${venue.city}</p>
        <div class="card-meta">
          <span class="time">${ev.start} – ${ev.end}</span>
          <span class="price">Desde ${ev.price}€</span>
        </div>
        <button type="button" class="card-expand-btn" aria-label="Ver más detalles">
          <span>Más información</span>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9l6 6 6-6" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </button>
      </div>
      <div class="card-more">
        <p>${venue.description}</p>
        <p class="card-more-address">${venue.address ? venue.address : "Dirección pendiente de confirmar"}</p>
        <a class="card-more-link" href="discoteca.html?id=${ev.venueId}#agenda">Ver ficha completa de ${venue.name} →</a>
      </div>
    </div>`;
}

function cityTileHTML(city, count) {
  return `
    <button type="button" class="city-tile" onclick="filterByCity('${city.replace(/'/g, "\\'")}')">
      <img src="https://picsum.photos/seed/${encodeURIComponent(city)}/500/500" alt="${city}">
      <div class="city-tile-overlay">
        <span class="city-tile-name">${city}</span>
        <span class="city-tile-count">${count} discoteca${count === 1 ? "" : "s"}</span>
      </div>
    </button>`;
}

function filterByCity(city) {
  const zoneSelect = document.querySelector("#zoneSelect");
  if (zoneSelect) zoneSelect.value = city;
  document.querySelector("#searchBtn")?.click();
  document.querySelector("#directorio")?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function venueTileHTML(v) {
  const noEvents = !v.reviews && getVenueEventCount(v.id) === 0;
  return `
    <a class="venue-tile" href="discoteca.html?id=${v.id}" data-venue-id="${v.id}">
      <img src="${v.hero}" alt="${v.name}" loading="lazy">
      ${v.logo ? `<div class="tile-logo-badge"><img src="${v.logo}" alt="${v.name} logo"></div>` : ""}
      <button type="button" class="tile-fav-btn" data-venue-id="${v.id}" aria-label="Añadir a favoritos">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.8 4.6a5.5 5.5 0 00-7.8 0L12 5.6l-1-1a5.5 5.5 0 00-7.8 7.8l1 1L12 21l7.8-7.8 1-1a5.5 5.5 0 000-7.6z"/></svg>
      </button>
      ${noEvents ? `<span class="card-genre" style="top:auto;bottom:56px;">Ficha en proceso</span>` : ""}
      <div class="info">
        <h4>${v.name}</h4>
        <span>${v.city}</span>
      </div>
    </a>`;
}

// Engancha el corazón de favoritos en cualquier grid de venue-tile (una vez, delegado)
// y marca los que ya son favoritos del usuario si ha iniciado sesión.
function initTileFavorites(containerSelector) {
  const container = document.querySelector(containerSelector);
  if (!container || container.dataset.favBound) return;
  container.dataset.favBound = "1";

  container.addEventListener("click", async (e) => {
    const btn = e.target.closest(".tile-fav-btn");
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();
    const user = await getCurrentUser();
    if (!user) {
      openAuthModal("login");
      return;
    }
    const nowFav = await toggleFavoriteForCurrentUser(btn.dataset.venueId);
    btn.classList.toggle("active", !!nowFav);
  });

  syncTileFavorites(containerSelector);
}

async function syncTileFavorites(containerSelector) {
  const container = document.querySelector(containerSelector);
  if (!container) return;
  const user = await getCurrentUser();
  if (!user) return;
  const favIds = await getFavoritesForCurrentUser();
  container.querySelectorAll(".tile-fav-btn").forEach(btn => {
    btn.classList.toggle("active", favIds.includes(btn.dataset.venueId));
  });
}

function renderFeaturedParties(targetSelector, events) {
  const el = document.querySelector(targetSelector);
  if (!el) return;
  el.innerHTML = events.map(eventCardHTML).join("");
}

// Delega el clic en cualquier contenedor de tarjetas de eventos, una sola vez:
// - clic en "Más información" → despliega/cierra el panel, sin navegar
// - clic dentro del panel desplegado → deja que el enlace interno actúe normal
// - clic en cualquier otro punto de la tarjeta → va directo a la ficha de la discoteca
function initCardExpansion(containerSelector) {
  const container = document.querySelector(containerSelector);
  if (!container || container.dataset.expandBound) return;
  container.dataset.expandBound = "1";
  container.addEventListener("click", (e) => {
    const btn = e.target.closest(".card-expand-btn");
    if (btn) {
      const card = btn.closest(".card");
      card?.classList.toggle("open");
      return;
    }
    if (e.target.closest(".card-more")) return;
    const card = e.target.closest(".card");
    if (card?.dataset.venue) {
      window.location.href = `discoteca.html?id=${card.dataset.venue}#agenda`;
    }
  });
}

function renderVenueStrip(targetSelector, venues) {
  const el = document.querySelector(targetSelector);
  if (!el) return;
  el.innerHTML = venues.map(venueTileHTML).join("");
}

// Rellena un <select> de ciudades de forma segura para llamarlo varias veces
// (sustituye las opciones en vez de añadir más encima cada vez).
function populateCitySelect(selector, allLabel) {
  const el = document.querySelector(selector);
  if (!el) return;
  const cities = [...new Set(VENUES.map(v => v.city))].sort();
  el.innerHTML = `<option value="all">${allLabel}</option>` + cities.map(c => `<option value="${c}">${c}</option>`).join("");
}

// ---- Búsqueda y filtros de la home ----
function initHomeSearch() {
  const searchInput = document.querySelector("#searchInput");
  const genreSelect = document.querySelector("#genreSelect");
  const zoneSelect = document.querySelector("#zoneSelect");
  const ageSelect = document.querySelector("#ageSelect");
  const goBtn = document.querySelector("#searchBtn");
  const resultsHead = document.querySelector("#resultsHead");
  const resultsGrid = document.querySelector("#featuredParties");
  const emptyState = document.querySelector("#emptyState");
  const cityResults = document.querySelector("#cityResults");
  const cityResultsHead = document.querySelector("#cityResultsHead");
  const cityResultsSub = document.querySelector("#cityResultsSub");
  const cityResultsGrid = document.querySelector("#cityResultsGrid");

  if (!resultsGrid) return;

  initCardExpansion("#featuredParties");

  function applyFilters() {
    const q = (searchInput?.value || "").trim().toLowerCase();
    const genre = genreSelect?.value || "all";
    const zone = zoneSelect?.value || "all";
    const age = ageSelect?.value || "all";

    let list = EVENTS.filter(ev => {
      const venue = getVenue(ev.venueId);
      const matchesQuery = !q ||
        ev.name.toLowerCase().includes(q) ||
        venue.name.toLowerCase().includes(q) ||
        venue.city.toLowerCase().includes(q) ||
        venue.zone.toLowerCase().includes(q) ||
        ev.genre.toLowerCase().includes(q);
      const matchesGenre = genre === "all" || ev.genre === genre;
      const matchesZone = zone === "all" || venue.city === zone;
      const matchesAge = age === "all" || String(venue.minAge) === age;
      const evDate = new Date(ev.date);
      if (evDate < TODAY) return false; // nunca mostrar eventos que ya pasaron

      let matchesDate = true;
      if (dateFilterState.mode === "date" && dateFilterState.date) {
        matchesDate = ev.date === dateFilterState.date;
      } else if (dateFilterState.mode !== "all") {
        const diffDays = Math.round((evDate - TODAY) / 86400000);
        if (dateFilterState.mode === "today") matchesDate = diffDays === 0;
        if (dateFilterState.mode === "weekend") matchesDate = diffDays >= 0 && diffDays <= 2;
        if (dateFilterState.mode === "week") matchesDate = diffDays >= 0 && diffDays <= 7;
      }
      return matchesQuery && matchesGenre && matchesDate && matchesZone && matchesAge;
    });

    resultsGrid.innerHTML = list.map(eventCardHTML).join("");
    const filtersActive = q || genre !== "all" || zone !== "all" || age !== "all" || dateFilterState.mode !== "all";
    if (resultsHead) {
      resultsHead.textContent = filtersActive
        ? `${list.length} evento${list.length === 1 ? "" : "s"} encontrado${list.length === 1 ? "" : "s"}`
        : "Eventos especiales";
    }
    if (emptyState) {
      emptyState.style.display = list.length === 0 ? "block" : "none";
      emptyState.textContent = zone !== "all"
        ? `Aún no hay eventos anunciados en ${zone}, pero puedes ver sus discotecas justo debajo.`
        : "No hay eventos que coincidan con tu búsqueda. Prueba a cambiar los filtros.";
    }

    // Lo más importante: si el usuario ha elegido una ciudad, enseñarle
    // directamente sus discotecas ahí mismo, haya o no eventos anunciados.
    if (cityResults) {
      if (zone === "all") {
        cityResults.style.display = "none";
      } else {
        const cityVenues = VENUES
          .filter(v => v.city === zone)
          .sort((a, b) => a.name.localeCompare(b.name));
        cityResults.style.display = "block";
        if (cityResultsHead) cityResultsHead.textContent = `Discotecas en ${zone}`;
        if (cityResultsSub) {
          cityResultsSub.textContent = cityVenues.length > 0
            ? `${cityVenues.length} discoteca${cityVenues.length === 1 ? "" : "s"} en ${zone}.`
            : `Todavía no tenemos discotecas de ${zone} en la base.`;
        }
        cityResultsGrid.innerHTML = cityVenues.map(venueTileHTML).join("");
        initTileFavorites("#cityResultsGrid");
      }
    }
  }

  // Los filtros solo se aplican al pulsar "Buscar fiestas" (o Enter en el buscador de texto)
  function handleSearchSubmit() {
    const q = (searchInput?.value || "").trim();
    if (q) {
      const matches = VENUES.filter(v => v.name.toLowerCase().includes(q.toLowerCase()));
      if (matches.length === 1) {
        window.location.href = `discoteca.html?id=${matches[0].id}`;
        return;
      }
    }
    applyFilters();
  }
  goBtn?.addEventListener("click", handleSearchSubmit);
  searchInput?.addEventListener("keydown", e => { if (e.key === "Enter") handleSearchSubmit(); });

  // Si se llega desde otra página con ?q=..., precarga y busca automáticamente
  const params = new URLSearchParams(location.search);
  const incomingQuery = params.get("q");
  if (incomingQuery && searchInput) searchInput.value = incomingQuery;

  applyFilters();

  // Se expone para poder repintar los resultados cuando lleguen datos reales
  // de Supabase (assets/data-sync.js), sin tener que volver a enganchar los
  // listeners de los botones (eso solo pasa una vez, arriba).
  window.__refreshHomeResults = applyFilters;

  if (incomingQuery) {
    document.querySelector("#buscador")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

// ---- Buscador de la barra de navegación (funciona desde cualquier página) ----
function initNavSearch() {
  const input = document.querySelector("#searchInput");
  const btn = document.querySelector("#navSearchBtn");
  if (!input) return;

  const onHome = /(^|\/)index\.html$/.test(location.pathname) || location.pathname === "/" || location.pathname.endsWith("/");

  function go() {
    const q = input.value.trim();
    if (!q) return;
    const qLower = q.toLowerCase();
    const matches = VENUES.filter(v => v.name.toLowerCase().includes(qLower));
    if (matches.length === 1) {
      window.location.href = `discoteca.html?id=${matches[0].id}`;
      return;
    }
    if (onHome) {
      document.querySelector("#searchBtn")?.click();
    } else {
      window.location.href = `index.html?q=${encodeURIComponent(q)}#buscador`;
    }
  }

  if (!onHome) {
    input.addEventListener("keydown", e => { if (e.key === "Enter") go(); });
  }
  btn?.addEventListener("click", go);
}

// ---- Calendario desplegable para el filtro de fecha ----
function initDatePicker() {
  const trigger = document.querySelector("#dateTrigger");
  const label = document.querySelector("#dateTriggerLabel");
  const popover = document.querySelector("#datePopover");
  const calendarEl = document.querySelector("#dateCalendar");
  const quickBtns = document.querySelectorAll(".date-quick-btn");
  if (!trigger || !popover || !calendarEl) return;

  const monthNames = ["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];
  let viewYear = TODAY.getFullYear();
  let viewMonth = TODAY.getMonth();

  const eventDates = new Set(EVENTS.map(e => e.date));

  function pad(n) { return String(n).padStart(2, "0"); }

  function renderCalendar() {
    const firstDay = new Date(viewYear, viewMonth, 1);
    const startOffset = (firstDay.getDay() + 6) % 7; // lunes = 0
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

    let cells = "";
    for (let i = 0; i < startOffset; i++) cells += `<span class="cal-day empty"></span>`;
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${viewYear}-${pad(viewMonth + 1)}-${pad(d)}`;
      const hasEvent = eventDates.has(dateStr);
      const isSelected = dateFilterState.mode === "date" && dateFilterState.date === dateStr;
      cells += `<button type="button" class="cal-day${hasEvent ? " has-event" : ""}${isSelected ? " selected" : ""}" data-date="${dateStr}">${d}</button>`;
    }

    calendarEl.innerHTML = `
      <div class="cal-header">
        <button type="button" class="cal-nav" id="calPrev" aria-label="Mes anterior">‹</button>
        <span class="cal-month">${monthNames[viewMonth]} ${viewYear}</span>
        <button type="button" class="cal-nav" id="calNext" aria-label="Mes siguiente">›</button>
      </div>
      <div class="cal-weekdays">
        <span>L</span><span>M</span><span>X</span><span>J</span><span>V</span><span>S</span><span>D</span>
      </div>
      <div class="cal-grid">${cells}</div>
    `;

    calendarEl.querySelector("#calPrev").addEventListener("click", () => {
      viewMonth--; if (viewMonth < 0) { viewMonth = 11; viewYear--; }
      renderCalendar();
    });
    calendarEl.querySelector("#calNext").addEventListener("click", () => {
      viewMonth++; if (viewMonth > 11) { viewMonth = 0; viewYear++; }
      renderCalendar();
    });
    calendarEl.querySelectorAll(".cal-day:not(.empty)").forEach(btn => {
      btn.addEventListener("click", () => {
        dateFilterState.mode = "date";
        dateFilterState.date = btn.dataset.date;
        const d = new Date(btn.dataset.date);
        label.textContent = `${d.getDate()} de ${monthNames[d.getMonth()]}`;
        quickBtns.forEach(b => b.classList.remove("active"));
        closePopover();
        renderCalendar();
      });
    });
  }

  function openPopover() { popover.classList.add("open"); }
  function closePopover() { popover.classList.remove("open"); }

  trigger.addEventListener("click", (e) => {
    e.stopPropagation();
    popover.classList.contains("open") ? closePopover() : openPopover();
  });
  document.addEventListener("click", (e) => {
    if (!popover.contains(e.target) && e.target !== trigger) closePopover();
  });

  const quickLabels = { all: "Cualquier fecha", today: "Hoy", weekend: "Este finde", week: "Esta semana" };
  quickBtns.forEach(btn => {
    btn.addEventListener("click", () => {
      dateFilterState.mode = btn.dataset.quick;
      dateFilterState.date = null;
      label.textContent = quickLabels[btn.dataset.quick];
      quickBtns.forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      renderCalendar();
    });
  });

  renderCalendar();
}

// ---- Sorpréndeme: elige una fiesta al azar según la zona escogida ----
function initSurprise() {
  const zoneSelect = document.querySelector("#surpriseZone");
  const btn = document.querySelector("#surpriseBtn");
  const resultEl = document.querySelector("#surpriseResult");
  if (!btn || !resultEl) return;

  btn.addEventListener("click", () => {
    const zone = zoneSelect?.value || "all";
    const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
    const pool = EVENTS.filter(ev => {
      const venue = getVenue(ev.venueId);
      return (zone === "all" || venue.city === zone) && new Date(ev.date) >= hoy;
    });

    if (pool.length > 0) {
      const pick = pool[Math.floor(Math.random() * pool.length)];
      const venue = getVenue(pick.venueId);
      resultEl.innerHTML = `
        <a class="surprise-pick" href="discoteca.html?id=${venue.id}#agenda">
          <img src="${pick.img}" alt="${pick.name}">
          <div class="surprise-pick-info">
            <span class="event-tag">${pick.genre}</span>
            <h3>${pick.name}</h3>
            <p>${venue.name} · ${venue.zone}</p>
            <span class="surprise-pick-time">${pick.start} – ${pick.end} · Desde ${pick.price}€</span>
          </div>
        </a>
      `;
      return;
    }

    // No hay eventos anunciados en esa ciudad — en vez de saltarnos el filtro
    // en silencio, proponemos una discoteca real de esa misma ciudad.
    const venuesInZone = zone === "all" ? VENUES : VENUES.filter(v => v.city === zone);
    if (venuesInZone.length === 0) {
      resultEl.innerHTML = `<p class="surprise-placeholder">No encontramos discotecas en esa ciudad todavía.</p>`;
      return;
    }
    const venue = venuesInZone[Math.floor(Math.random() * venuesInZone.length)];
    resultEl.innerHTML = `
      <a class="surprise-pick" href="discoteca.html?id=${venue.id}">
        <img src="${venue.hero}" alt="${venue.name}">
        <div class="surprise-pick-info">
          <span class="event-tag">Sin eventos anunciados</span>
          <h3>${venue.name}</h3>
          <p>${venue.city} · ${venue.zone}</p>
          <span class="surprise-pick-time">Aún no hay fiestas confirmadas aquí, pero échale un vistazo</span>
        </div>
      </a>
    `;
  });
}

document.addEventListener("DOMContentLoaded", () => {
  initHomeSearch();
});
