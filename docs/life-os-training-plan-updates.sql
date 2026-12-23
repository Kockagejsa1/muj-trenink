create table public.training_plan_updates (
 plan_id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 effective_from date not null,
 payload jsonb not null check(jsonb_typeof(payload)='object' AND payload ? 'days' AND jsonb_typeof(payload->'days')='array'),
 created_at timestamptz not null default now()
);
create index training_plan_updates_user_created on public.training_plan_updates(user_id,created_at desc);
alter table public.training_plan_updates enable row level security;
revoke all on table public.training_plan_updates from public,anon,authenticated;
grant select on table public.training_plan_updates to authenticated;
create policy training_plan_updates_select_own on public.training_plan_updates for select to authenticated using ((select auth.uid())=user_id);
