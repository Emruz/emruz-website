-- Meaning matching (#104): each entry's fingerprints from the chat's sentence model, 384 numbers
-- per text (its question, each other wording, and question with answer), stored flat. Filled when
-- a version is read or an entry changes; empty means "not computed yet". Optional columns only.
alter table kb_entries      add column if not exists vecs real[];
alter table chat_kb_entries add column if not exists vecs real[];
