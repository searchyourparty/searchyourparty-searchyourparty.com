// api/scrape-fourvenues.js
//
// Función serverless de Vercel que lee la agenda de cada discoteca dada de alta
// en Fourvenues y actualiza la tabla `events` de Supabase.
//
// Se ejecuta sola cada día según lo programado en vercel.json (cron), o se puede
// disparar a mano visitando la URL con la cabecera de autorización correcta.
//
// ⚠️ LÍMITE IMPORTANTE (plan Hobby de Vercel): esta función tiene solo 10 segundos
// para terminar. Con pocas discotecas (hasta 8-10 aprox.) debería ir bien, pero si
// en el futuro añadís muchas más a Fourvenues, esta función empezará a fallar por
// tiempo agotado — en ese momento haría falta pasar al plan Pro (300s) o dividir
// el trabajo en varias funciones más pequeñas.
//
// Variables de entorno necesarias en Vercel (Settings → Environment Variables):
//   SUPABASE_URL              — la misma que ya usáis en assets/auth.js
//   SUPABASE_SERVICE_ROLE_KEY — clave de "service role" (NO la anon key).
//                                Se saca de Supabase → Settings → API.
//                                Esta clave puede escribir en la base de datos,
//                                así que solo debe vivir aquí, nunca en el navegador.
//
// CRON_SECRET la genera Vercel automáticamente al añadir el cron — no hace falta
// que la inventéis ni la configuréis a mano.

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

// Meses en español -> número, para poder construir una fecha real a partir de
// "Jue, 13 de agosto" tal como lo devuelve Fourvenues.
const MESES = {
  enero: "01", febrero: "02", marzo: "03", abril: "04", mayo: "05", junio: "06",
  julio: "07", agosto: "08", septiembre: "09", octubre: "10", noviembre: "11", diciembre: "12",
};

function parseFourvenuesDate(texto, hoy = new Date()) {
  // texto tipo: "Jue, 13 de agosto"
  const m = texto.match(/(\d{1,2})\s+de\s+([a-záéíóú]+)/i);
  if (!m) return null;
  const dia = m[1].padStart(2, "0");
  const mesNombre = m[2].toLowerCase();
  const mes = MESES[mesNombre];
  if (!mes) return null;

  let anio = hoy.getFullYear();
  // Si el mes/día ya pasó este año, asumimos que es del año que viene
  // (Fourvenues nunca muestra eventos pasados en "Próximos eventos", pero por si acaso)
  const candidata = new Date(`${anio}-${mes}-${dia}`);
  if (candidata < hoy) anio += 1;

  return `${anio}-${mes}-${dia}`;
}

// Extrae los eventos de la página de una discoteca en Fourvenues.
// La estructura real (comprobada a mano) es:
//   "Jue, 13 de agosto00:0006:00BREAK OUT B4F Más información"
// es decir: día+fecha, hora inicio, hora fin, nombre del evento, "Más información"
// Solo nos interesan los eventos de HOY hasta dentro de 2 semanas — más lejos
// que eso, la fecha suele cambiar o el evento se cancela, así que mejor no
// guardarlo hasta que esté más cerca y el scraper vuelva a pasar por él.
const VENTANA_DIAS = 14;

function dentroDeLaVentana(fechaStr) {
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  const fecha = new Date(fechaStr + "T00:00:00");
  const limite = new Date(hoy);
  limite.setDate(limite.getDate() + VENTANA_DIAS);
  return fecha >= hoy && fecha <= limite;
}

function parseFourvenuesEvents(html, venueId) {
  const eventos = [];

  // Fourvenues repite el patrón: fecha ... HH:MM ... HH:MM ... NOMBRE ... "Más información"
  const regex = /([A-Za-záéíóú]{3},\s*\d{1,2}\s+de\s+[a-záéíóú]+)(\d{2}:\d{2})(\d{2}:\d{2})([^\n]+?)Más información/gi;

  let match;
  while ((match = regex.exec(html)) !== null) {
    const [, fechaTexto, horaInicio, horaFin, nombre] = match;
    const fecha = parseFourvenuesDate(fechaTexto);
    if (!fecha) continue;
    if (!dentroDeLaVentana(fecha)) continue; // fuera del rango de 2 semanas, lo ignoramos por ahora

    eventos.push({
      id: `${venueId}-${fecha}-${nombre.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40)}`,
      venue_id: venueId,
      name: nombre.trim(),
      date: fecha,
      start_time: horaInicio,
      end_time: horaFin,
      genre: "Comercial", // Fourvenues no da género musical en el listado; queda un valor por defecto
      price: 0,           // el precio real está en la página del evento, no en el listado — pendiente de mejora
      img: "",
      source: "fourvenues",
    });
  }

  return eventos;
}

async function fetchVenuePage(slug) {
  const url = `https://site.fourvenues.com/es/${slug}`;
  const res = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; SearchYourPartyBot/1.0)" },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} al leer ${url}`);
  return res.text();
}

async function upsertEvents(eventos) {
  if (eventos.length === 0) return { inserted: 0 };
  const res = await fetch(`${SUPABASE_URL}/rest/v1/events?on_conflict=venue_id,name,date`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "apikey": SUPABASE_KEY,
      "Authorization": `Bearer ${SUPABASE_KEY}`,
      "Prefer": "resolution=merge-duplicates",
    },
    body: JSON.stringify(eventos),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Error al guardar en Supabase: ${errText}`);
  }
  return { inserted: eventos.length };
}

async function getVenuesToScrape() {
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/venues?source_type=eq.fourvenues&select=id,fourvenues_slug`,
    { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } }
  );
  if (!res.ok) {
    const detalle = await res.text().catch(() => "");
    throw new Error(`No se pudo leer la lista de discotecas de Fourvenues (HTTP ${res.status}): ${detalle}`);
  }
  return res.json();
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

// Borra de Supabase los eventos que ya pasaron, para que la base de datos no
// se llene de fiestas viejas con el paso de los días.
async function limpiarEventosPasados() {
  const hoyStr = new Date().toISOString().slice(0, 10);
  await fetch(`${SUPABASE_URL}/rest/v1/events?date=lt.${hoyStr}`, {
    method: "DELETE",
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
    },
  });
}

export const config = {
  maxDuration: 10, // Límite real del plan Hobby. Si pasáis a Pro, podéis subir esto hasta 300.
};

export default async function handler(req, res) {
  // Protección: solo Vercel Cron (o vosotros con la contraseña) pueden disparar esto
  const authHeader = req.headers["authorization"];
  if (process.env.CRON_SECRET && authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return res.status(401).json({ error: "No autorizado" });
  }
  if (!SUPABASE_URL || !SUPABASE_KEY) {
    return res.status(500).json({ error: "Faltan variables de entorno de Supabase" });
  }

  await limpiarEventosPasados();

  const venues = await getVenuesToScrape();
  const resumen = [];

  for (const venue of venues) {
    if (!venue.fourvenues_slug) continue;
    try {
      const html = await fetchVenuePage(venue.fourvenues_slug);
      const eventos = parseFourvenuesEvents(html, venue.id);
      await upsertEvents(eventos);
      await markScraped(venue.id, "ok");
      resumen.push({ venue: venue.id, eventos: eventos.length, estado: "ok" });
    } catch (err) {
      await markScraped(venue.id, "error");
      resumen.push({ venue: venue.id, estado: "error", detalle: String(err) });
    }
    // Pequeña pausa entre discotecas para no saturar Fourvenues.
    // OJO: si esto empieza a fallar por tiempo agotado en Vercel (plan Hobby = 10s),
    // reduce este valor o quítalo, o divide las discotecas en varias tandas.
    await new Promise((r) => setTimeout(r, 200));
  }

  return res.status(200).json({ ok: true, resumen });
}
