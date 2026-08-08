// SearchYourParty — autenticación y datos reales con Supabase
//
// PASOS PARA EL EQUIPO (una sola vez):
// 1. Crea un proyecto gratis en https://supabase.com
// 2. Ejecuta el archivo supabase-schema.sql en el SQL Editor de vuestro proyecto
// 3. En Authentication → Providers → Email, desactiva "Confirm email"
// 4. En Project Settings → API, copia el "Project URL" y la "anon public key"
// 5. Pégalos aquí abajo, en SUPABASE_URL y SUPABASE_ANON_KEY
//
// Hasta que rellenéis esto, el login/registro mostrará un aviso en vez de
// fallar en silencio o dejar la página en blanco.

const SUPABASE_URL = "https://lovstdixpdububpjxqtu.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxvdnN0ZGl4cGR1YnVicGp4cXR1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODYwMzQyOTgsImV4cCI6MjEwMTYxMDI5OH0.pfPvda1eRxAHB5KRK_AeSXnqHulMfFTcNrZqk60Spjw";

const supabaseClient = (SUPABASE_URL && SUPABASE_ANON_KEY && window.supabase)
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

function supabaseReady() {
  return !!supabaseClient;
}

async function registerAccount({ nombre, apellidos, birthdate, email, password, consent }) {
  if (!supabaseReady()) {
    return { ok: false, error: "La conexión con la base de datos aún no está configurada (falta SUPABASE_URL/KEY en assets/auth.js)." };
  }
  const { data, error } = await supabaseClient.auth.signUp({ email, password });
  if (error) return { ok: false, error: error.message };

  if (!data.session) {
    return {
      ok: false,
      error: "Te hemos enviado un email de confirmación. Confírmalo y luego inicia sesión — o, si sois el equipo, desactivad \"Confirm email\" en Supabase para que esto no haga falta."
    };
  }

  // Aseguramos que la sesión nueva esté completamente activa antes de escribir
  // en la tabla profiles (si no, la política de seguridad puede rechazar el
  // insert por llegar todavía "sin autenticar").
  await supabaseClient.auth.setSession({
    access_token: data.session.access_token,
    refresh_token: data.session.refresh_token
  });

  const userId = data.user?.id;
  if (userId) {
    let { error: profileError } = await supabaseClient
      .from("profiles")
      .insert({ id: userId, nombre, apellidos, birthdate, consent });

    if (profileError) {
      // Reintento único tras una breve espera, por si la sesión tardó en activarse
      await new Promise(resolve => setTimeout(resolve, 500));
      const retry = await supabaseClient
        .from("profiles")
        .insert({ id: userId, nombre, apellidos, birthdate, consent });
      profileError = retry.error;
    }

    if (profileError) return { ok: false, error: profileError.message };
  }
  return { ok: true };
}

async function loginAccount(email, password) {
  if (!supabaseReady()) {
    return { ok: false, error: "La conexión con la base de datos aún no está configurada (falta SUPABASE_URL/KEY en assets/auth.js)." };
  }
  const { error } = await supabaseClient.auth.signInWithPassword({ email, password });
  if (error) return { ok: false, error: "Email o contraseña incorrectos." };
  return { ok: true };
}

async function logoutSession() {
  if (!supabaseReady()) return;
  await supabaseClient.auth.signOut();
}

// Devuelve { id, email, nombre, apellidos, birthdate, avatar_url, consent } o null
async function getCurrentUser() {
  if (!supabaseReady()) return null;
  const { data: { user } } = await supabaseClient.auth.getUser();
  if (!user) return null;
  const { data: profile } = await supabaseClient
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();
  return { email: user.email, ...(profile || {}) };
}

async function updateCurrentUser(patch) {
  if (!supabaseReady()) return null;
  const { data: { user } } = await supabaseClient.auth.getUser();
  if (!user) return null;
  const { data, error } = await supabaseClient
    .from("profiles")
    .update(patch)
    .eq("id", user.id)
    .select()
    .maybeSingle();
  if (error) { console.error(error); return null; }
  return { email: user.email, ...(data || {}) };
}

async function isFavoriteForCurrentUser(venueId) {
  if (!supabaseReady()) return false;
  const { data: { user } } = await supabaseClient.auth.getUser();
  if (!user) return false;
  const { data } = await supabaseClient
    .from("favorites")
    .select("venue_id")
    .eq("user_id", user.id)
    .eq("venue_id", venueId)
    .maybeSingle();
  return !!data;
}

async function toggleFavoriteForCurrentUser(venueId) {
  if (!supabaseReady()) return null;
  const { data: { user } } = await supabaseClient.auth.getUser();
  if (!user) return null;
  const already = await isFavoriteForCurrentUser(venueId);
  if (already) {
    await supabaseClient.from("favorites").delete().eq("user_id", user.id).eq("venue_id", venueId);
    return false;
  } else {
    await supabaseClient.from("favorites").insert({ user_id: user.id, venue_id: venueId });
    return true;
  }
}

async function getFavoritesForCurrentUser() {
  if (!supabaseReady()) return [];
  const { data: { user } } = await supabaseClient.auth.getUser();
  if (!user) return [];
  const { data } = await supabaseClient.from("favorites").select("venue_id").eq("user_id", user.id);
  return (data || []).map(r => r.venue_id);
}
