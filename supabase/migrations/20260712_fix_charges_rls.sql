-- Corrige políticas RLS de charges para o modelo customers + contracts.
-- Execute no SQL Editor do Supabase se renovações/cobranças falharem com erro 42501.

drop policy if exists "charges_select_own" on public.charges;
drop policy if exists "charges_insert_own" on public.charges;
drop policy if exists "charges_update_own" on public.charges;
drop policy if exists "charges_delete_own" on public.charges;

create policy "charges_select_own"
  on public.charges
  for select
  to authenticated
  using (user_id = auth.uid());

create policy "charges_insert_own"
  on public.charges
  for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1
      from public.contracts ct
      where ct.id = cliente_id
        and ct.user_id = auth.uid()
    )
  );

create policy "charges_update_own"
  on public.charges
  for update
  to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (
      select 1
      from public.contracts ct
      where ct.id = cliente_id
        and ct.user_id = auth.uid()
    )
  );

create policy "charges_delete_own"
  on public.charges
  for delete
  to authenticated
  using (user_id = auth.uid());
