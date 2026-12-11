-- Fase 5: estado de cuenta «casada». Va solo porque Postgres no deja usar un valor nuevo de enum
-- en la misma transacción que lo añade (0016 lo usa).
alter type public.account_status add value if not exists 'married';
