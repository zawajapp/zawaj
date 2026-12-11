-- Fase 4 · Nuevo estado de una presentación: conversación terminada por uno de los dos.
-- Va solo en su propia migración: Postgres no deja usar un valor nuevo de un enum en la misma transacción.
alter type public.intro_status add value if not exists 'ended';
