// api/scrape-own-sites.js
//
// A diferencia de api/scrape-fourvenues.js (que sirve para TODAS las
// discotecas que usan Fourvenues con la misma plantilla), este archivo lee
// las webs PROPIAS de cada discoteca — y cada web es distinta, así que cada
// una necesita su propio "lector" (parser) hecho a medida.
//
// ⚠️ IMPORTANTE — léelo antes de dar esto por sentado:
// No he podido probar estos lectores contra el HTML real que devuelve cada
// web (mi entorno solo puede ver una versión ya "traducida a texto" de la
// página, no el HTML en bruto). Es MUY posible que haga falta ajustar el
// patrón de búsqueda (la "regex") en cuanto lo veamos fallar en los logs de
// Vercel — eso es normal y esperable, no es que esté mal hecho a propósito.
//
// Cómo añadir una discoteca nueva a este archivo:
// 1. Comprueba que su web tiene una página de agenda/eventos de verdad
//    (no solo Instagram) — pídemelo y la reviso.
// 2. Escribe una función parseXxx(html) nueva, siguiendo el patrón de
//    parseApolo() de aquí abajo.
// 3. Añádela al array SITIOS al final del archivo.
// 4. En Supabase, actualiza esa discoteca: source_type = 'own_website'.
//
// Variables de entorno: las mismas que scrape-fourvenues.js
// (SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY).

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const MESES = {
  enero: "01", febrero: "02", marzo: "03", abril: "04", mayo: "05", junio: "06",
  julio: "07", agosto: "08", septiembre: "09", octubre: "10", noviembre: "11", diciembre: "12",
};

const VENTANA_DIAS = 14;

function dentroDeLaVentana(fechaStr) {
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  const fecha = new Date(fechaStr + "T00:00:00");
  const limite = new Date(hoy);
  limite.setDate(limite.getDate() + VENTANA_DIAS);
  return fecha >= hoy && fecha <= limite;
}

// ------------------------------------------------------------------
// SALA APOLO — sala-apolo.com/es/agenda
//
// La página agrupa los eventos bajo encabezados de fecha tipo:
//   "Lunes 10 Agosto"
// y cada evento aparece como:
//   "CineClub 113 · La (3) · 21:00 · CINECLUB 113: Gabbers! - VTRX KDDO"
// (categoría · sala · hora · nombre)
// ------------------------------------------------------------------
function parseApolo(html) {
  const eventos = [];
  const hoy = new Date();
  const anioActual = hoy.getFullYear();

  // Encabezados de fecha: "Lunes 10 Agosto", "Martes 11 Agosto", etc.
  const fechaRegex = /(Lunes|Martes|Miércoles|Jueves|Viernes|Sábado|Domingo)\s+(\d{1,2})\s+([A-Za-záéíóú]+)/g;
  // Cada evento aparece como: "Ciclo · Sala · HH:MM [Nombre del evento](url)"
  const eventoRegex = /([^·\n\[\]]+?)\s*·\s*([^·\n\[\]]+?)\s*·\s*(\d{2}:\d{2})\s*\[([^\]]+)\]/g;

  // Partimos el texto por cada encabezado de fecha, y buscamos los eventos
  // que caen justo después de cada uno, antes del siguiente encabezado.
  const partes = html.split(fechaRegex);
  // partes[0] = todo antes del primer encabezado (lo ignoramos)
  // luego se repite: [díaSemana, día, mes, contenidoHastaElSiguienteEncabezado, ...]
  for (let i = 1; i < partes.length; i += 4) {
    const dia = partes[i + 1];
    const mesNombre = (partes[i + 2] || "").toLowerCase().trim();
    const contenido = partes[i + 3] || "";
    const mes = MESES[mesNombre];
    if (!dia || !mes) continue;

    let anio = anioActual;
    let candidata = new Date(`${anio}-${mes}-${dia.padStart(2, "0")}`);
    // Solo saltar al año siguiente si está claramente muy en el pasado (más de 45
    // días) — evita confundir "hace un par de días" con "el año que viene" por
    // pequeños desfases entre la fecha del evento y el momento en que se lee la web.
    const diffDiasApolo = (hoy - candidata) / 86400000;
    if (diffDiasApolo > 45) { anio += 1; }
    const fecha = `${anio}-${mes}-${dia.padStart(2, "0")}`;
    if (!dentroDeLaVentana(fecha)) continue;

    let m;
    eventoRegex.lastIndex = 0;
    while ((m = eventoRegex.exec(contenido)) !== null) {
      const [, ciclo, sala, hora, nombre] = m;
      const nombreLimpio = nombre.trim();
      if (!nombreLimpio) continue;

      eventos.push({
        id: `apolo-${fecha}-${nombreLimpio.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40)}`,
        venue_id: "apolo",
        name: nombreLimpio,
        date: fecha,
        start_time: hora,
        end_time: "",
        genre: ciclo.trim().toLowerCase().includes("concierto") ? "Indie" : "Comercial",
        price: 0,
        img: "",
        source: "own_website",
      });
    }
  }

  return eventos;
}

// ------------------------------------------------------------------
// OTTO ZUTZ — ottozutz.com/event
//
// Web hecha con Wix. Cada evento tiene su fecha y hora incrustadas
// directamente en la URL, así que no dependemos de leer el texto visible:
//   https://www.ottozutz.com/events/la-casita-club-2026-08-08-23-59
// ------------------------------------------------------------------
function parseOttoZutz(html) {
  const eventos = [];
  const regex = /\[([^\]]+)\]\(https:\/\/www\.ottozutz\.com\/events\/[^)]*-(\d{4})-(\d{2})-(\d{2})-(\d{2})-(\d{2})\)/g;
  const vistos = new Set();

  let m;
  while ((m = regex.exec(html)) !== null) {
    const [, nombre, anio, mes, dia, hora, minuto] = m;
    if (/compra tus entradas|book|entradas/i.test(nombre)) continue;
    const fecha = `${anio}-${mes}-${dia}`;
    if (!dentroDeLaVentana(fecha)) continue;
    const clave = `${fecha}-${nombre}`;
    if (vistos.has(clave)) continue;
    vistos.add(clave);

    eventos.push({
      id: `otto-zutz-${fecha}-${nombre.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40)}`,
      venue_id: "otto-zutz",
      name: nombre.trim(),
      date: fecha,
      start_time: `${hora}:${minuto}`,
      end_time: "",
      genre: "Comercial",
      price: 0,
      img: "",
      source: "own_website",
    });
  }
  return eventos;
}

// ------------------------------------------------------------------
// CITY HALL — cityhallbarcelona.com/event-list
//
// También Wix. El nombre del evento va seguido de una fecha en texto
// tipo "lun, 10 ago" (sin año, hay que calcularlo).
// ------------------------------------------------------------------
const MESES_CITYHALL = {
  ene: "01", feb: "02", mar: "03", abr: "04", may: "05", jun: "06",
  jul: "07", ago: "08", sep: "09", oct: "10", nov: "11", dic: "12",
};

function parseCityHall(html) {
  const eventos = [];
  const hoy = new Date();
  const anioActual = hoy.getFullYear();
  const regex = /\[([^\]]+)\]\([^)]+\)\s*\n+\s*(?:lun|mar|mié|jue|vie|sáb|dom)[a-záéíóú]*\.?,\s*(\d{1,2})\s+([a-zé]{3,4})/gi;
  const vistos = new Set();

  let m;
  while ((m = regex.exec(html)) !== null) {
    const [, nombre, dia, mesAbrev] = m;
    if (/compra tus entradas/i.test(nombre)) continue;
    const mes = MESES_CITYHALL[mesAbrev.toLowerCase().replace(".", "")];
    if (!mes) continue;

    let anio = anioActual;
    let candidata = new Date(`${anio}-${mes}-${dia.padStart(2, "0")}`);
    const diffDias = (hoy - candidata) / 86400000;
    if (diffDias > 45) { anio += 1; candidata = new Date(`${anio}-${mes}-${dia.padStart(2, "0")}`); }
    const fecha = `${anio}-${mes}-${dia.padStart(2, "0")}`;
    if (!dentroDeLaVentana(fecha)) continue;

    const clave = `${fecha}-${nombre}`;
    if (vistos.has(clave)) continue;
    vistos.add(clave);

    eventos.push({
      id: `city-hall-${fecha}-${nombre.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40)}`,
      venue_id: "city-hall",
      name: nombre.trim(),
      date: fecha,
      start_time: "",
      end_time: "",
      genre: "Comercial",
      price: 0,
      img: "",
      source: "own_website",
    });
  }
  return eventos;
}

// ------------------------------------------------------------------
// Registro de webs propias que sabemos leer. Para añadir una discoteca
// nueva, añade aquí su entrada con su propio parser.
// ------------------------------------------------------------------
const SITIOS = [
  { venueId: "apolo", url: "https://www.sala-apolo.com/es/agenda", parser: parseApolo },
  { venueId: "otto-zutz", url: "https://www.ottozutz.com/event", parser: parseOttoZutz },
  { venueId: "city-hall", url: "https://www.cityhallbarcelona.com/event-list", parser: parseCityHall },
];

async function fetchPagina(url) {
  const res = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; SearchYourPartyBot/1.0)" },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} al leer ${url}`);
  return res.text();
}

async function upsertEvents(eventos) {
  if (eventos.length === 0) return;
  const res = await fetch(`${SUPABASE_URL}/rest/v1/events?on_conflict=venue_id,name,date`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
      Prefer: "resolution=merge-duplicates",
    },
    body: JSON.stringify(eventos),
  });
  if (!res.ok) throw new Error(`Error al guardar en Supabase: ${await res.text()}`);
}

async function markScraped(venueId, status) {
  await fetch(`${SUPABASE_URL}/rest/v1/venues?id=eq.${venueId}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
    },
    body: JSON.stringify({ last_scraped_at: new Date().toISOString(), scrape_status: status }),
  });
}

export const config = {
  maxDuration: 10, // Límite del plan Hobby — si añades muchos sitios, esto puede necesitar dividirse
};

export default async function handler(req, res) {
  const authHeader = req.headers["authorization"];
  if (process.env.CRON_SECRET && authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return res.status(401).json({ error: "No autorizado" });
  }
  if (!SUPABASE_URL || !SUPABASE_KEY) {
    return res.status(500).json({ error: "Faltan variables de entorno de Supabase" });
  }

  const resumen = [];

  for (const sitio of SITIOS) {
    try {
      const html = await fetchPagina(sitio.url);
      const eventos = sitio.parser(html);
      await upsertEvents(eventos);
      await markScraped(sitio.venueId, "ok");
      resumen.push({ venue: sitio.venueId, eventos: eventos.length, estado: "ok" });
    } catch (err) {
      await markScraped(sitio.venueId, "error");
      resumen.push({ venue: sitio.venueId, estado: "error", detalle: String(err) });
    }
  }

  return res.status(200).json({ ok: true, resumen });
}
