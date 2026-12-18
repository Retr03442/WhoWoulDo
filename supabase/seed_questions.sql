-- ============================================================================
-- Spicy Ask — Seed delle domande ufficiali (Fase 3)
-- Incollare integralmente nel SQL Editor di Supabase ed eseguire.
--
-- Le domande ufficiali hanno:
--   group_id  = NULL      (valgono per tutte le stanze)
--   author_id = NULL      (non appartengono a un utente)
--   is_custom = false     (database precaricato)
--
-- Lo script è idempotente: rieseguirlo non crea duplicati.
-- Per ripartire da zero:
--   delete from public.questions where is_custom = false and group_id is null;
-- ============================================================================

insert into public.questions (group_id, author_id, text, is_spicy, is_custom)
select v.group_id, v.author_id, v.text, v.is_spicy, v.is_custom
from (
  values
    -- ------------------------------------------------------------------------
    -- 10 domande NON Spicy
    -- ------------------------------------------------------------------------
    (null::uuid, null::uuid, 'Qual è il tuo talento inutile ma di cui vai fiero?', false, false),
    (null::uuid, null::uuid, 'Qual è il viaggio che rifaresti domani?', false, false),
    (null::uuid, null::uuid, 'Qual è il piatto che ti rappresenta al 100%?', false, false),
    (null::uuid, null::uuid, 'Qual è la serie che hai divorato senza vergogna?', false, false),
    (null::uuid, null::uuid, 'Cosa faresti con un giorno completamente libero e nessun impegno?', false, false),
    (null::uuid, null::uuid, 'Qual è il consiglio più prezioso che hai ricevuto?', false, false),
    (null::uuid, null::uuid, 'Qual è la piccola cosa che ti mette subito di buon umore?', false, false),
    (null::uuid, null::uuid, 'Se potessi imparare una cosa nuova in un weekend, cosa sceglieresti?', false, false),
    (null::uuid, null::uuid, 'Qual è il tuo posto del cuore e perché?', false, false),
    (null::uuid, null::uuid, 'Qual è la tradizione a cui non rinunceresti mai?', false, false),

    -- ------------------------------------------------------------------------
    -- 10 domande Spicy
    -- ------------------------------------------------------------------------
    (null::uuid, null::uuid, 'Qual è la bugia più grande che hai detto per evitare un appuntamento?', true, false),
    (null::uuid, null::uuid, 'Qual è la cosa più imbarazzante che hai fatto per attirare l''attenzione di qualcuno?', true, false),
    (null::uuid, null::uuid, 'Hai mai controllato il telefono di qualcuno di nascosto? Racconta.', true, false),
    (null::uuid, null::uuid, 'Qual è il tuo flirt più disastroso?', true, false),
    (null::uuid, null::uuid, 'Qual è la scusa più creativa che hai usato per uscire da una serata?', true, false),
    (null::uuid, null::uuid, 'Qual è il segreto più innocuo che hai tenuto a un amico?', true, false),
    (null::uuid, null::uuid, 'Hai mai provato sentimenti per qualcuno che non dovevi? Senza nomi.', true, false),
    (null::uuid, null::uuid, 'Qual è la cosa più folle che hai fatto per amore?', true, false),
    (null::uuid, null::uuid, 'Qual è la tua red flag che riconosci di avere?', true, false),
    (null::uuid, null::uuid, 'Qual è il messaggio che hai scritto e poi cancellato all''ultimo secondo?', true, false)
) as v(group_id, author_id, text, is_spicy, is_custom)
where not exists (
  select 1
  from public.questions q
  where q.is_custom = false
    and q.group_id is null
    and q.text = v.text
);

-- ----------------------------------------------------------------------------
-- Aggiungere una nuova domanda ufficiale:
-- insert into public.questions (group_id, author_id, text, is_spicy, is_custom)
-- values (null, null, 'La tua nuova domanda', false, false);
-- ----------------------------------------------------------------------------

-- Verifica rapida del seed.
select
  count(*) as domande_ufficiali,
  count(*) filter (where is_spicy) as spicy,
  count(*) filter (where not is_spicy) as non_spicy
from public.questions
where is_custom = false
  and group_id is null;
