-- Ejecutar en Supabase → SQL Editor
--
-- Quita los eventos de EJEMPLO (inventados a mano durante el desarrollo)
-- de las discotecas que todavía NO tienen ningún scraper real conectado.
-- Mejor mostrar "aún no hay eventos anunciados" (honesto) que datos falsos.
--
-- Las 7 discotecas que SÍ tienen scraper (Fourvenues + Apolo propio) no se
-- tocan aquí — sus eventos de ejemplo se irán sustituyendo solos en cuanto
-- el scraper corra.

delete from events
where source = 'manual'
  and venue_id in ('razzmatazz', 'opium', 'ku', 'shoko', 'jamboree', 'moog', 'la-terrrazza');
