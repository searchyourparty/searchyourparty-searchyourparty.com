-- Ejecutar en Supabase → SQL Editor, después de haber cargado
-- supabase-migration-data.sql

update venues
set source_type = 'own_website',
    own_events_url = 'https://www.sala-apolo.com/es/agenda'
where id = 'apolo';
