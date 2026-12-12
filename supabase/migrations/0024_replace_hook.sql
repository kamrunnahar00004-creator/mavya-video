-- 0024: Replace takes the made hook out of the video for good.
-- mavya_patch_run (0019) kept the made hook whenever a save arrived without one: right for a save made before a new
-- clip landed, wrong for Replace, which takes it out on purpose. The route (src/app/api/runs/[id]/route.ts) already
-- tells the two apart by the hook's history; this function now does the same. Only that condition changes.
create or replace function public.mavya_patch_run(p_user uuid,p_run uuid,p_patch jsonb,p_base text default null,p_check boolean default false,p_save text default null,p_mine jsonb default '[]'::jsonb) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare r runs; patch jsonb; words jsonb; result jsonb;
begin
 select * into r from runs where id=p_run and user_id=p_user for update;
 if not found then return null; end if;
 if p_check and (r.data->>'editVersion') is not null and p_base is distinct from (r.data->>'editVersion')
    and not (jsonb_typeof(p_mine)='array' and (r.data->>'editSave') is not null and p_mine ? (r.data->>'editSave')) then
  -- byGeneration: the newer version is a finished generation's, made right after the version this save was based on
  -- (editPrev): not another copy, so that page saves its edits again on the generation's version.
  return jsonb_build_object('stale',true,'byGeneration',(r.data->>'editSave') is null and (r.data->>'editPrev') is not null and (r.data->>'editPrev') is not distinct from p_base);
 end if;
 patch := p_patch-'id'-'createdAt'-'updatedAt'-'exports'-'editVersion'-'editSave'-'editPrev'-'editPrevSave';
 if jsonb_typeof(patch->'hook')='object'
    and coalesce(jsonb_typeof(patch->'hook'->'generated'),'null')='null'
    and jsonb_typeof(r.data->'hook'->'generated')='object'
    -- Replace (founder 2026-12-13: the downloaded video still had the replaced hook): the page moves the clip into the
    -- hook's history first, so a save whose history holds the current clip takes it out on purpose. The route has
    -- checked this since 2026-12-03; this function never did, so it put the old hook back on every Replace.
    and not (jsonb_typeof(patch->'hook'->'versions')='array' and exists (
     select 1 from jsonb_array_elements(patch->'hook'->'versions') v
     where v->>'src' is not distinct from r.data->'hook'->'generated'->>'src'
       and v->>'at' is not distinct from r.data->'hook'->'generated'->>'at')) then
  words := coalesce(patch->'hook'->'text',r.data->'hook'->'text','""'::jsonb);
  patch := jsonb_set(patch,'{hook}',(r.data->'hook')||jsonb_build_object('text',words));
  if jsonb_typeof(patch->'texts')='array' and jsonb_typeof(r.data->'texts')='array' then
   patch := jsonb_set(patch,'{texts}',coalesce((
    select jsonb_agg(case when item->>'id'='hook' then item||jsonb_build_object('text',words) else item end order by ord)
    from jsonb_array_elements(r.data->'texts') with ordinality as t(item,ord)
   ),'[]'::jsonb));
  end if;
 end if;
 if p_check then patch := patch||jsonb_build_object('editVersion',gen_random_uuid()::text,'editSave',p_save,'editPrev',null,'editPrevSave',null); end if;
 update runs set data=r.data||patch||jsonb_build_object('updatedAt',to_char(clock_timestamp() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"')),updated_at=now()
 where id=p_run and user_id=p_user returning data into result;
 return result;
end $$;
revoke all on function public.mavya_patch_run(uuid,uuid,jsonb,text,boolean,text,jsonb) from public,anon,authenticated;
grant execute on function public.mavya_patch_run(uuid,uuid,jsonb,text,boolean,text,jsonb) to service_role;
