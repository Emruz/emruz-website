-- Other ways to ask an entry (#100), searched like its question. Additive: the previous deploy
-- never sets the column, and the default keeps its inserts working.
alter table kb_entries      add column if not exists also text[] not null default '{}';
alter table chat_kb_entries add column if not exists also text[] not null default '{}';

-- Question and other phrasings A, tags B, answer C (was question A, tags B, answer C)
create or replace function kb_entries_search_update() returns trigger language plpgsql as $$
begin
  new.search :=
    setweight(to_tsvector('english', coalesce(new.question, '') || ' ' || array_to_string(new.also, ' ')), 'A') ||
    setweight(to_tsvector('english', array_to_string(new.tags, ' ')), 'B') ||
    setweight(to_tsvector('english', coalesce(new.answer, '')), 'C');
  return new;
end $$;
drop trigger if exists kb_entries_search_trg on kb_entries;
create trigger kb_entries_search_trg before insert or update of question, also, answer, tags on kb_entries
  for each row execute function kb_entries_search_update();
drop trigger if exists chat_kb_entries_search_trg on chat_kb_entries;
create trigger chat_kb_entries_search_trg before insert or update of question, also, answer, tags on chat_kb_entries
  for each row execute function kb_entries_search_update();
