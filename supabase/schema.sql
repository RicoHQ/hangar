-- Hangar database schema. Every table has row level security: you only see projects you belong to.

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default 'New member' check (char_length(name) between 1 and 60),
  color text not null default '#2f6fed' check (color ~ '^#[0-9a-fA-F]{6}$'),
  created_at timestamptz not null default now()
);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  description text not null default '' check (char_length(description) <= 2000),
  color text not null default '#2f6fed' check (color ~ '^#[0-9a-fA-F]{6}$'),
  status text not null default 'active' check (status in ('active','paused','done')),
  due_date date,
  owner_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.project_members (
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'editor' check (role in ('owner','admin','editor','viewer')),
  joined_at timestamptz not null default now(),
  primary key (project_id, user_id)
);
create index project_members_user_idx on public.project_members(user_id);

create table public.invites (
  token text primary key default replace(gen_random_uuid()::text, '-', ''),
  project_id uuid not null references public.projects(id) on delete cascade,
  role text not null default 'editor' check (role in ('admin','editor','viewer')),
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days'
);

create table public.items (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  parent_id uuid references public.items(id) on delete cascade,
  type text not null check (type in ('folder','file','doc','board')),
  name text not null check (char_length(name) between 1 and 200),
  mime text,
  size bigint not null default 0 check (size >= 0),
  storage_path text,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  updated_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  trashed_at timestamptz,
  check (storage_path is null or storage_path like project_id::text || '/%')
);
create index items_project_idx on public.items(project_id);
create index items_parent_idx on public.items(parent_id);

create table public.item_content (
  item_id uuid primary key references public.items(id) on delete cascade,
  data text not null default '',
  version integer not null default 0
);

create table public.stars (
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  item_id uuid not null references public.items(id) on delete cascade,
  primary key (user_id, item_id)
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  notes text not null default '' check (char_length(notes) <= 5000),
  status text not null default 'todo' check (status in ('todo','doing','review','done')),
  priority text not null default 'normal' check (priority in ('low','normal','high')),
  assignee uuid references public.profiles(id) on delete set null,
  due_date date,
  position double precision not null default extract(epoch from now()),
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index tasks_project_idx on public.tasks(project_id);
create index tasks_assignee_idx on public.tasks(assignee);

-- item_id null = project chat; set = comment on a file. at_seconds pins a comment to a moment in audio/video.
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  item_id uuid references public.items(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 4000),
  at_seconds double precision check (at_seconds >= 0),
  created_at timestamptz not null default now()
);
create index messages_project_idx on public.messages(project_id, created_at);
create index messages_item_idx on public.messages(item_id);

create table public.activity (
  id bigint generated always as identity primary key,
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  verb text not null,
  subject text not null default '',
  item_id uuid,
  created_at timestamptz not null default now()
);
create index activity_project_idx on public.activity(project_id, created_at desc);

-- ---------- helpers (security definer so policies do not recurse) ----------
create function public.my_role(p uuid) returns text language sql stable security definer set search_path = public as
$$ select role from project_members where project_id = p and user_id = auth.uid() $$;

create function public.is_member(p uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists(select 1 from project_members where project_id = p and user_id = auth.uid()) $$;

create function public.can_edit(p uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists(select 1 from project_members where project_id = p and user_id = auth.uid() and role in ('owner','admin','editor')) $$;

create function public.can_admin(p uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists(select 1 from project_members where project_id = p and user_id = auth.uid() and role in ('owner','admin')) $$;

create function public.shares_project(u uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists(select 1 from project_members a join project_members b using (project_id) where a.user_id = auth.uid() and b.user_id = u) $$;

create function public.item_project(i uuid) returns uuid language sql stable security definer set search_path = public as
$$ select project_id from items where id = i $$;

-- storage paths start with the project id; compares as text so a malformed path is simply denied
create function public.path_access(path text, need_edit boolean) returns boolean language sql stable security definer set search_path = public as
$$ select exists(select 1 from project_members where project_id::text = split_part(path, '/', 1) and user_id = auth.uid()
     and (not need_edit or role in ('owner','admin','editor'))) $$;

-- realtime topics look like item:<uuid> or project:<uuid>
create function public.topic_access(topic text, need_edit boolean) returns boolean language sql stable security definer set search_path = public as
$$ select exists(select 1 from project_members m where m.user_id = auth.uid()
     and (not need_edit or m.role in ('owner','admin','editor'))
     and (topic = 'project:' || m.project_id::text
          or (topic like 'item:%' and exists(select 1 from items i where i.project_id = m.project_id and i.id::text = split_part(topic, ':', 2))))) $$;

-- ---------- triggers ----------
create function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles(id, name, color) values (
    new.id,
    left(coalesce(nullif(trim(new.raw_user_meta_data->>'name'), ''), split_part(coalesce(new.email, 'New member'), '@', 1)), 60),
    (array['#2f6fed','#d9480f','#0b8a5f','#b3267a','#8a6100','#5b4bd6','#0a7f96'])[1 + floor(random()*7)::int]);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create function public.add_owner() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into project_members(project_id, user_id, role) values (new.id, new.owner_id, 'owner');
  return new;
end $$;
create trigger project_owner after insert on public.projects for each row execute function public.add_owner();

create function public.touch() returns trigger language plpgsql set search_path = public as
$$ begin new.updated_at = now(); return new; end $$;
create trigger projects_touch before update on public.projects for each row execute function public.touch();
create trigger items_touch before update on public.items for each row execute function public.touch();

-- a folder must live in the same project and cannot be moved inside itself
create function public.check_parent() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.parent_id is null then return new; end if;
  if not exists(select 1 from items where id = new.parent_id and project_id = new.project_id and type = 'folder') then
    raise exception 'That folder does not exist in this project';
  end if;
  if exists(with recursive up as (
      select id, parent_id from items where id = new.parent_id
      union select i.id, i.parent_id from items i join up on i.id = up.parent_id)
    select 1 from up where id = new.id) then
    raise exception 'A folder cannot be moved inside itself';
  end if;
  return new;
end $$;
create trigger items_parent before insert or update of parent_id, project_id on public.items for each row execute function public.check_parent();

create function public.make_content() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.type in ('doc','board') then insert into item_content(item_id) values (new.id); end if;
  return new;
end $$;
create trigger items_content after insert on public.items for each row execute function public.make_content();

create function public.content_saved() returns trigger language plpgsql security definer set search_path = public as $$
begin
  update items set updated_by = auth.uid() where id = new.item_id;
  return new;
end $$;
create trigger content_touch after update on public.item_content for each row execute function public.content_saved();

create function public.check_message() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.item_id is not null and not exists(select 1 from items where id = new.item_id and project_id = new.project_id) then
    raise exception 'That file is not in this project';
  end if;
  return new;
end $$;
create trigger messages_item before insert on public.messages for each row execute function public.check_message();

create function public.log_item() returns trigger language plpgsql security definer set search_path = public as $$
declare v text;
begin
  if tg_op = 'INSERT' then v := case when new.type = 'file' then 'uploaded' else 'created' end;
  elsif old.trashed_at is null and new.trashed_at is not null then v := 'trashed';
  elsif old.trashed_at is not null and new.trashed_at is null then v := 'restored';
  elsif old.name <> new.name then v := 'renamed';
  else return new; end if;
  insert into activity(project_id, user_id, verb, subject, item_id) values (new.project_id, auth.uid(), v, new.name, new.id);
  return new;
end $$;
create trigger items_log after insert or update on public.items for each row execute function public.log_item();

create function public.log_task() returns trigger language plpgsql security definer set search_path = public as $$
declare v text;
begin
  if tg_op = 'INSERT' then v := 'added task';
  elsif old.status <> new.status and new.status = 'done' then v := 'finished task';
  else return new; end if;
  insert into activity(project_id, user_id, verb, subject) values (new.project_id, auth.uid(), v, new.title);
  return new;
end $$;
create trigger tasks_log after insert or update on public.tasks for each row execute function public.log_task();

-- ---------- invites ----------
create function public.invite_preview(t text) returns table(project_id uuid, project_name text, color text, role text, already_member boolean)
language sql stable security definer set search_path = public as
$$ select p.id, p.name, p.color, i.role, is_member(p.id) from invites i join projects p on p.id = i.project_id
   where i.token = t and i.expires_at > now() $$;

create function public.join_project(t text) returns uuid language plpgsql security definer set search_path = public as $$
declare inv invites; added int;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select * into inv from invites where token = t and expires_at > now();
  if not found then raise exception 'This invite link has expired or was turned off'; end if;
  insert into project_members(project_id, user_id, role) values (inv.project_id, auth.uid(), inv.role) on conflict do nothing;
  get diagnostics added = row_count;
  if added > 0 then insert into activity(project_id, user_id, verb) values (inv.project_id, auth.uid(), 'joined the project'); end if;
  return inv.project_id;
end $$;

-- ---------- row level security ----------
alter table public.profiles enable row level security;
alter table public.projects enable row level security;
alter table public.project_members enable row level security;
alter table public.invites enable row level security;
alter table public.items enable row level security;
alter table public.item_content enable row level security;
alter table public.stars enable row level security;
alter table public.tasks enable row level security;
alter table public.messages enable row level security;
alter table public.activity enable row level security;

create policy "see teammates" on public.profiles for select to authenticated using (id = auth.uid() or shares_project(id));
create policy "edit self" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy "members read" on public.projects for select to authenticated using (owner_id = auth.uid() or is_member(id));
create policy "create own" on public.projects for insert to authenticated with check (owner_id = auth.uid());
create policy "admins update" on public.projects for update to authenticated using (can_admin(id)) with check (can_admin(id));
create policy "owner deletes" on public.projects for delete to authenticated using (my_role(id) = 'owner');

create policy "members read" on public.project_members for select to authenticated using (user_id = auth.uid() or is_member(project_id));
create policy "admins change roles" on public.project_members for update to authenticated
  using (can_admin(project_id) and role <> 'owner') with check (can_admin(project_id) and role <> 'owner');
create policy "leave or remove" on public.project_members for delete to authenticated
  using (role <> 'owner' and (user_id = auth.uid() or can_admin(project_id)));

create policy "admins read" on public.invites for select to authenticated using (can_admin(project_id));
create policy "admins create" on public.invites for insert to authenticated with check (can_admin(project_id) and created_by = auth.uid());
create policy "admins delete" on public.invites for delete to authenticated using (can_admin(project_id));

create policy "members read" on public.items for select to authenticated using (is_member(project_id));
create policy "editors add" on public.items for insert to authenticated with check (can_edit(project_id) and created_by = auth.uid());
create policy "editors update" on public.items for update to authenticated using (can_edit(project_id)) with check (can_edit(project_id));
create policy "editors delete" on public.items for delete to authenticated using (can_edit(project_id));

create policy "members read" on public.item_content for select to authenticated using (is_member(item_project(item_id)));
create policy "editors save" on public.item_content for update to authenticated using (can_edit(item_project(item_id))) with check (can_edit(item_project(item_id)));

create policy "own stars" on public.stars for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid() and is_member(item_project(item_id)));

create policy "members read" on public.tasks for select to authenticated using (is_member(project_id));
create policy "editors add" on public.tasks for insert to authenticated with check (can_edit(project_id));
create policy "editors update" on public.tasks for update to authenticated using (can_edit(project_id)) with check (can_edit(project_id));
create policy "editors delete" on public.tasks for delete to authenticated using (can_edit(project_id));

create policy "members read" on public.messages for select to authenticated using (is_member(project_id));
create policy "members write" on public.messages for insert to authenticated with check (user_id = auth.uid() and is_member(project_id));
create policy "own or admin delete" on public.messages for delete to authenticated using ((user_id = auth.uid() and is_member(project_id)) or can_admin(project_id));

create policy "members read" on public.activity for select to authenticated using (is_member(project_id));

-- ---------- grants ----------
revoke all on public.profiles, public.projects, public.project_members, public.invites, public.items, public.item_content,
  public.stars, public.tasks, public.messages, public.activity from anon, authenticated;
grant select on public.profiles, public.projects, public.project_members, public.invites, public.items, public.item_content,
  public.stars, public.tasks, public.messages, public.activity to authenticated;
grant update (name, color) on public.profiles to authenticated;
grant insert, delete on public.projects to authenticated;
grant update (name, description, color, status, due_date) on public.projects to authenticated;
grant update (role) on public.project_members to authenticated;
grant delete on public.project_members to authenticated;
grant insert (project_id, role), delete on public.invites to authenticated;
grant insert, delete on public.items to authenticated;
grant update (name, parent_id, trashed_at, size, mime, updated_by) on public.items to authenticated;
grant update (data, version) on public.item_content to authenticated;
grant insert, delete on public.stars to authenticated;
grant insert, delete on public.tasks to authenticated;
grant update (title, notes, status, priority, assignee, due_date, position) on public.tasks to authenticated;
grant insert (project_id, item_id, body, at_seconds), delete on public.messages to authenticated;
grant all on all tables in schema public to service_role;

revoke execute on all functions in schema public from public, anon;
grant execute on function public.my_role(uuid), public.is_member(uuid), public.can_edit(uuid), public.can_admin(uuid),
  public.shares_project(uuid), public.item_project(uuid), public.path_access(text, boolean), public.topic_access(text, boolean),
  public.invite_preview(text), public.join_project(text) to authenticated;

-- ---------- file storage (private bucket) ----------
insert into storage.buckets (id, name, public) values ('files', 'files', false) on conflict (id) do nothing;
create policy "hangar read" on storage.objects for select to authenticated using (bucket_id = 'files' and public.path_access(name, false));
create policy "hangar upload" on storage.objects for insert to authenticated with check (bucket_id = 'files' and public.path_access(name, true));
create policy "hangar replace" on storage.objects for update to authenticated using (bucket_id = 'files' and public.path_access(name, true)) with check (bucket_id = 'files' and public.path_access(name, true));
create policy "hangar delete" on storage.objects for delete to authenticated using (bucket_id = 'files' and public.path_access(name, true));

-- ---------- realtime ----------
alter publication supabase_realtime add table public.projects, public.project_members, public.items, public.tasks, public.messages, public.activity;
create policy "hangar listen" on realtime.messages for select to authenticated using (public.topic_access(realtime.topic(), false));
create policy "hangar send" on realtime.messages for insert to authenticated with check (public.topic_access(realtime.topic(), extension = 'broadcast'));
