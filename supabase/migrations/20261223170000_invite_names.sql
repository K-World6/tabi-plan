-- 招待に、だれ宛かの名前をつける。読み書きできるのは管理者だけ(名前の列 label は前からある)
alter table public.invites add constraint invites_label_len check (char_length(label) <= 40);
create policy invites_upd on public.invites for update to authenticated using (public.is_admin()) with check (public.is_admin());
grant update (label) on public.invites to authenticated;

drop function public.create_invite(uuid);
create function public.create_invite(p_team uuid, p_label text default '') returns text
language plpgsql security definer set search_path to 'public' as $$
declare t text; begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  insert into public.invites (team_id, label, created_by)
    values (p_team, left(btrim(coalesce(p_label, '')), 40), (select auth.uid())) returning token into t;
  return t;
end $$;
revoke execute on function public.create_invite(uuid, text) from public, anon, authenticated;
grant execute on function public.create_invite(uuid, text) to authenticated;
