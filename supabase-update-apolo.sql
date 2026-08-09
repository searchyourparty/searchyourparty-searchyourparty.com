-- Ejecutar en Supabase → SQL Editor, después de haber cargado
-- supabase-migration-data.sql

update venues
set source_type = 'own_website',
    own_events_url = 'https://www.sala-apolo.com/es/agenda'
where id = 'apolo';

update venues
set source_type = 'own_website',
    own_events_url = 'https://www.ottozutz.com/event'
where id = 'otto-zutz';

update venues
set source_type = 'own_website',
    own_events_url = 'https://www.cityhallbarcelona.com/event-list'
where id = 'city-hall';
