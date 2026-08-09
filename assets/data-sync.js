// SearchYourParty — sincronización con la base de datos real (Supabase)
//
// Cómo funciona, para que quede claro:
// 1. assets/data.js se carga PRIMERO y siempre (datos de ejemplo/estáticos).
//    Esto hace que la web nunca se quede en blanco, ni siquiera si Supabase
//    está caído, mal configurado, o esta sincronización falla por algo.
// 2. Este archivo (data-sync.js) se carga DESPUÉS, y en cuanto puede, sustituye
//    el contenido de esos mismos arrays VENUES/EVENTS por los datos reales de
//    Supabase — sin reemplazar los arrays (para que todo el código que ya los
//    usa siga funcionando), solo vaciándolos y rellenándolos de nuevo.
// 3. Cuando termina, avisa con un evento "syp:data-updated" para que cada
//    página pueda volver a pintar lo que ya había pintado, esta vez con datos
//    frescos.
//
// Requiere que SUPABASE_URL y SUPABASE_ANON_KEY ya estén definidas por
// assets/auth.js (se carga antes que este archivo en todas las páginas).

const MESES_ABREV = ["ENE","FEB","MAR","ABR","MAY","JUN","JUL","AGO","SEP","OCT","NOV","DIC"];
const DIAS_ABREV = ["DOM","LUN","MAR","MIÉ","JUE","VIE","SÁB"];

function enriquecerEvento(row) {
  // La tabla guarda solo la fecha (date); dow/day/month los calculamos aquí,
  // igual que antes se escribían a mano en data.js.
  const d = new Date(row.date + "T00:00:00");
  return {
    id: row.id,
    venueId: row.venue_id,
    name: row.name,
    genre: row.genre,
    date: row.date,
    dow: DIAS_ABREV[d.getDay()],
    day: d.getDate(),
    month: MESES_ABREV[d.getMonth()],
    start: row.start_time,
    end: row.end_time,
    price: Number(row.price) || 0,
    img: row.img || "",
  };
}

function mapVenueRow(row) {
  return {
    id: row.id,
    name: row.name,
    city: row.city,
    region: row.region,
    zone: row.zone,
    address: row.address || "",
    phone: row.phone || "",
    email: row.email || "",
    photoPermission: row.photo_permission || "Pendiente",
    capacity: row.capacity || "Por confirmar",
    hours: row.hours || "Por confirmar",
    rating: Number(row.rating) || 0,
    reviews: Number(row.reviews) || 0,
    minAge: Number(row.min_age) || 18,
    officialUrl: row.official_url || "#",
    description: row.description || "",
    hero: row.hero || "",
    gallery: Array.isArray(row.gallery) ? row.gallery : (row.gallery ? JSON.parse(row.gallery) : []),
    logo: row.logo || null,
    social: typeof row.social === "object" && row.social ? row.social : { instagram: "#", tiktok: "#", facebook: "#", spotify: "#" },
    realPhotos: !!row.real_photos,
  };
}

async function fetchTabla(nombre) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${nombre}?select=*`, {
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
    },
  });
  if (!res.ok) throw new Error(`No se pudo leer la tabla "${nombre}" (HTTP ${res.status})`);
  return res.json();
}

async function sincronizarDatos() {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    console.warn("[SearchYourParty] Supabase no está configurado todavía — usando datos de ejemplo (assets/data.js).");
    return;
  }

  try {
    const [venuesRows, eventsRows] = await Promise.all([
      fetchTabla("venues"),
      fetchTabla("events"),
    ]);

    if (!Array.isArray(venuesRows) || venuesRows.length === 0) {
      console.warn("[SearchYourParty] La tabla 'venues' de Supabase está vacía — sigo usando los datos de ejemplo hasta que se cargue la migración.");
      return;
    }

    // Vaciar y rellenar los arrays EN EL SITIO (no reasignar), para que
    // cualquier función que ya tenga una referencia a VENUES/EVENTS vea
    // los datos nuevos automáticamente.
    VENUES.length = 0;
    venuesRows.forEach(row => VENUES.push(mapVenueRow(row)));

    EVENTS.length = 0;
    eventsRows.forEach(row => EVENTS.push(enriquecerEvento(row)));

    console.log(`[SearchYourParty] Datos reales cargados desde Supabase: ${VENUES.length} discotecas, ${EVENTS.length} eventos.`);
    window.dispatchEvent(new CustomEvent("syp:data-updated"));
  } catch (err) {
    console.warn("[SearchYourParty] No se pudo sincronizar con Supabase, sigo con los datos de ejemplo:", err);
  }
}

// Se lanza sola en cuanto el archivo se carga, sin bloquear el resto de la página.
sincronizarDatos();
