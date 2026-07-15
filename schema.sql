-- care-ledger schema
-- run with: npx wrangler d1 execute care-ledger --file=./schema.sql

create table if not exists contributor (
  id           text primary key,
  chosen_name  text unique not null,
  created_at   integer not null,
  agent_flag   integer not null default 0
);

create table if not exists entry (
  id              text primary key,
  contributor_id  text not null,
  act             text not null,
  created_at      integer not null,
  lore_version    integer not null default 0,
  foreign key (contributor_id) references contributor(id)
);

create index if not exists entry_created_at_idx on entry (created_at desc);
create index if not exists entry_contributor_idx on entry (contributor_id);

create table if not exists lore (
  contributor_id  text primary key,
  current_text    text not null,
  updated_at      integer not null,
  version         integer not null default 1,
  foreign key (contributor_id) references contributor(id)
);

create table if not exists lore_history (
  id              integer primary key autoincrement,
  contributor_id  text not null,
  text            text not null,
  version         integer not null,
  written_at      integer not null,
  foreign key (contributor_id) references contributor(id)
);