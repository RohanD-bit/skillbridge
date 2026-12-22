-- SkillBridge Financial Decision Lab v1. Run once in the existing project's SQL Editor.
-- A name collision stops the transaction. No existing tables are replaced.
begin;
create schema skillbridge_lab;
revoke all on schema skillbridge_lab from public, anon;
grant usage on schema skillbridge_lab to authenticated;

create table skillbridge_lab.lab_runs (
 student_id uuid not null references auth.users(id) on delete cascade,
 id uuid not null,
 scenario smallint not null check (scenario between 0 and 10),
 completed_weeks smallint not null check (completed_weeks between 0 and 4),
 revision integer not null check (revision > 0),
 request_id uuid not null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 primary key(student_id,id)
);
create index lab_recent on skillbridge_lab.lab_runs(student_id,updated_at desc);
create table skillbridge_lab.lab_decisions (
 student_id uuid not null, id uuid not null,
 week smallint not null check (week between 1 and 4),
 withdraw integer not null check(withdraw between 0 and 1000000),
 spend integer not null check(spend between 0 and 1000000),
 save integer not null check(save between 0 and 1000000),
 primary key(student_id,id,week),
 foreign key(student_id,id) references skillbridge_lab.lab_runs on delete cascade
);
create table skillbridge_lab.lab_assessments (
 student_id uuid not null, id uuid not null,
 pre jsonb not null, post jsonb not null,
 primary key(student_id,id),
 foreign key(student_id,id) references skillbridge_lab.lab_runs on delete cascade,
 check(jsonb_array_length(pre)=3 and jsonb_array_length(post)=3
 and pre <@ '[0,1,null]'::jsonb and post <@ '[0,1,null]'::jsonb)
);
create table skillbridge_lab.lab_reflections (
 student_id uuid not null, id uuid not null,
 note text not null check(char_length(note) between 1 and 500),
 primary key(student_id,id),
 foreign key(student_id,id) references skillbridge_lab.lab_runs on delete cascade
);
do $policies$
declare t text;
begin
 foreach t in array array['lab_runs','lab_decisions','lab_assessments','lab_reflections'] loop
  execute format('alter table skillbridge_lab.%I enable row level security',t);
  execute format('revoke all on skillbridge_lab.%I from public, anon, authenticated',t);
  execute format('grant select, insert, update, delete on skillbridge_lab.%I to authenticated',t);
  execute format('create policy own_lab on skillbridge_lab.%I for all to authenticated using (student_id = (select auth.uid())) with check (student_id = (select auth.uid()))',t);
 end loop;
end; $policies$;

-- Keep scenario indices stable. Balances and scores are recomputed from the inputs.
create function public.skillbridge_lab_load(p_owner uuid)
returns jsonb language sql stable security invoker set search_path = '' as $load$
 select coalesce(jsonb_agg(jsonb_build_object(
 'id',r.id,'revision',r.revision,'scenario',r.scenario,'updated',r.updated_at,
 'history',coalesce((select jsonb_agg(jsonb_build_object('week',d.week,'withdraw',d.withdraw,'spend',d.spend,'save',d.save) order by d.week)
 from skillbridge_lab.lab_decisions d where d.student_id=r.student_id and d.id=r.id),'[]'::jsonb),
 'before',a.pre,'after',a.post,'note',coalesce(f.note,'')
 ) order by r.updated_at desc,r.id),'[]'::jsonb)
 from skillbridge_lab.lab_runs r
 join skillbridge_lab.lab_assessments a using(student_id,id)
 left join skillbridge_lab.lab_reflections f using(student_id,id)
 where r.student_id=auth.uid() and r.student_id=p_owner;
$load$;

create function public.skillbridge_lab_save(p_owner uuid,p_id uuid,p_revision integer,p_request uuid,p_data jsonb)
returns integer language plpgsql security invoker set search_path = '' as $save$
declare
 u uuid := auth.uid();
 n integer := jsonb_array_length(p_data->'history');
 v integer;
begin
 if u is null or u is distinct from p_owner then raise exception 'Account changed'; end if;
 if n is null or n>4 or p_data->>'note' is null then raise exception 'Invalid run'; end if;
 if exists(select 1 from skillbridge_lab.lab_runs where student_id=u and id=p_id and request_id=p_request and revision=p_revision+1) then return p_revision+1; end if;
 if p_revision=0 then
  insert into skillbridge_lab.lab_runs(student_id,id,scenario,completed_weeks,revision,request_id)
  values(u,p_id,(p_data->>'scenario')::smallint,n,1,p_request)
  on conflict do nothing returning revision into v;
 else
  update skillbridge_lab.lab_runs set completed_weeks=n,revision=revision+1,updated_at=now(),request_id=p_request
  where student_id=u and id=p_id and revision=p_revision and scenario=(p_data->>'scenario')::smallint and completed_weeks<=n
  returning revision into v;
 end if;
 if v is null then raise exception 'Run changed' using errcode='PT409'; end if;
 delete from skillbridge_lab.lab_decisions where student_id=u and id=p_id;
 insert into skillbridge_lab.lab_decisions(student_id,id,week,withdraw,spend,save)
 select u,p_id,i,(item->>'withdraw')::integer,(item->>'spend')::integer,(item->>'save')::integer
 from jsonb_array_elements(p_data->'history') with ordinality as decisions(item,i);
 insert into skillbridge_lab.lab_assessments values(u,p_id,p_data->'before',p_data->'after')
 on conflict(student_id,id) do update set pre=excluded.pre,post=excluded.post;
 delete from skillbridge_lab.lab_reflections where student_id=u and id=p_id;
 if p_data->>'note' <> '' then
  insert into skillbridge_lab.lab_reflections values(u,p_id,p_data->>'note');
 end if;
 return v;
end; $save$;

revoke all on function public.skillbridge_lab_load(uuid), public.skillbridge_lab_save(uuid,uuid,integer,uuid,jsonb) from public,anon;
grant execute on function public.skillbridge_lab_load(uuid), public.skillbridge_lab_save(uuid,uuid,integer,uuid,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
select count(*) as lab_tables_with_rls from pg_class where relnamespace='skillbridge_lab'::regnamespace and relkind='r' and relrowsecurity;
