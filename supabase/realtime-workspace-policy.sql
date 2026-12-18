-- Run once in Supabase SQL Editor before enabling Racik Realtime.
-- The token role can only SELECT its allowed broadcast topic. It cannot send
-- broadcasts or query business tables through Supabase APIs.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'racik_realtime') then
    create role racik_realtime
      nologin nosuperuser nocreatedb nocreaterole noinherit noreplication nobypassrls;
  end if;
end;
$$;

grant usage on schema realtime to racik_realtime;
grant select on table realtime.messages to racik_realtime;
grant usage on schema auth to racik_realtime;
grant execute on function auth.jwt() to racik_realtime;

drop policy if exists racik_workspace_realtime_read on realtime.messages;
create policy racik_workspace_realtime_read
  on realtime.messages
  for select
  to racik_realtime
  using (
    extension = 'broadcast'
    and (select realtime.topic()) = (select auth.jwt() ->> 'workspace_topic')
  );
