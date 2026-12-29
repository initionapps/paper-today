-- 0022 — `restore_backup`, now carrying each focus action's `completed` flag.
--
-- Same replace-not-edit reasoning as every prior version of this function.
-- What is new, and only this: the `monthly_focus` and `goal_monthly_focus`
-- inserts read `completed` (`0021`), rebuilt from its JSON array in order
-- exactly the way `important` already is (`0020`).
--
-- A backup written before `0021` has no `completed` key. That reads as
-- `'{}'` — "nothing in this cell is completed" — which `_completed_aligned`
-- accepts for any `items`, so every existing backup restores unchanged.

create or replace function public.restore_backup(payload jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());

  v_projects          jsonb := coalesce(nullif(payload->'projects',           'null'::jsonb), '[]'::jsonb);
  v_routines          jsonb := coalesce(nullif(payload->'routines',           'null'::jsonb), '[]'::jsonb);
  v_tasks             jsonb := coalesce(nullif(payload->'tasks',              'null'::jsonb), '[]'::jsonb);
  v_routine_logs      jsonb := coalesce(nullif(payload->'routine_logs',       'null'::jsonb), '[]'::jsonb);
  v_time_blocks       jsonb := coalesce(nullif(payload->'time_blocks',        'null'::jsonb), '[]'::jsonb);
  v_work_windows      jsonb := coalesce(nullif(payload->'work_windows',       'null'::jsonb), '[]'::jsonb);
  v_notes             jsonb := coalesce(nullif(payload->'notes',              'null'::jsonb), '[]'::jsonb);
  v_day_logs          jsonb := coalesce(nullif(payload->'day_logs',           'null'::jsonb), '[]'::jsonb);
  v_monthly_focus     jsonb := coalesce(nullif(payload->'monthly_focus',      'null'::jsonb), '[]'::jsonb);
  v_project_goals     jsonb := coalesce(nullif(payload->'project_goals',      'null'::jsonb), '[]'::jsonb);
  v_goal_monthly_focus jsonb := coalesce(nullif(payload->'goal_monthly_focus', 'null'::jsonb), '[]'::jsonb);
  v_goal_monthly_kpi  jsonb := coalesce(nullif(payload->'goal_monthly_kpi',   'null'::jsonb), '[]'::jsonb);

  v_counts jsonb := '{}'::jsonb;
  v_n integer;
begin
  if v_uid is null then
    raise exception 'restore_backup requires an authenticated session'
      using errcode = '28000';
  end if;

  if payload is null or jsonb_typeof(payload) <> 'object' then
    raise exception 'restore_backup expects a json object payload'
      using errcode = '22023';
  end if;

  ----------------------------------------------------------------------------
  -- Out with the old. Children before parents: the composite ownership foreign
  -- keys mean a project cannot leave while a task still points at it.
  ----------------------------------------------------------------------------
  delete from public.routine_logs       where user_id = v_uid;
  delete from public.tasks              where user_id = v_uid;
  delete from public.notes              where user_id = v_uid;
  delete from public.time_blocks        where user_id = v_uid;
  delete from public.work_windows       where user_id = v_uid;
  delete from public.day_logs           where user_id = v_uid;
  delete from public.monthly_focus      where user_id = v_uid;
  delete from public.goal_monthly_focus where user_id = v_uid;
  delete from public.goal_monthly_kpi   where user_id = v_uid;
  delete from public.project_goals      where user_id = v_uid;
  delete from public.routines           where user_id = v_uid;
  delete from public.projects           where user_id = v_uid;

  ----------------------------------------------------------------------------
  -- In with the new. Parents before children, same reason inverted.
  ----------------------------------------------------------------------------
  insert into public.projects
    (id, user_id, name, color, description, notes, sort_order, archived_at, created_at, updated_at)
  select
    (r->>'id')::uuid, v_uid,
    r->>'name',
    coalesce(r->>'color', 'blue'),
    coalesce(r->>'description', ''),
    coalesce(r->>'notes', ''),
    coalesce((r->>'sort_order')::double precision, 0),
    (r->>'archived_at')::timestamptz,
    coalesce((r->>'created_at')::timestamptz, now()),
    now()
  from jsonb_array_elements(v_projects) as r;
  get diagnostics v_n = row_count;
  v_counts := v_counts || jsonb_build_object('projects', v_n);

  insert into public.routines
    (id, user_id, title, weekdays, fixed_start_min, fixed_end_min, sort_order, archived_at, created_at, updated_at)
  select
    (r->>'id')::uuid, v_uid,
    r->>'title',
    coalesce(
      (select array_agg(w::smallint order by ordinality)
         from jsonb_array_elements_text(
           coalesce(nullif(r->'weekdays', 'null'::jsonb), '[]'::jsonb)
         ) with ordinality as t(w, ordinality)),
      '{}'::smallint[]
    ),
    (r->>'fixed_start_min')::smallint,
    (r->>'fixed_end_min')::smallint,
    coalesce((r->>'sort_order')::double precision, 0),
    (r->>'archived_at')::timestamptz,
    coalesce((r->>'created_at')::timestamptz, now()),
    now()
  from jsonb_array_elements(v_routines) as r;
  get diagnostics v_n = row_count;
  v_counts := v_counts || jsonb_build_object('routines', v_n);

  insert into public.tasks
    (id, user_id, project_id, title, detail, size, status, planned_date, due_date,
     is_important, sort_order, scheduled_start_min, scheduled_end_min,
     completed_at, created_at, updated_at)
  select
    (r->>'id')::uuid, v_uid,
    (r->>'project_id')::uuid,
    r->>'title',
    r->>'detail',
    coalesce((r->>'size')::public.task_size, 'medium'),
    coalesce((r->>'status')::public.task_status, 'open'),
    (r->>'planned_date')::date,
    (r->>'due_date')::date,
    coalesce((r->>'is_important')::boolean, false),
    coalesce((r->>'sort_order')::double precision, 0),
    (r->>'scheduled_start_min')::smallint,
    (r->>'scheduled_end_min')::smallint,
    (r->>'completed_at')::timestamptz,
    coalesce((r->>'created_at')::timestamptz, now()),
    now()
  from jsonb_array_elements(v_tasks) as r;
  get diagnostics v_n = row_count;
  v_counts := v_counts || jsonb_build_object('tasks', v_n);

  insert into public.routine_logs
    (id, user_id, routine_id, day, completed_at, scheduled_start_min, scheduled_end_min, created_at)
  select
    (r->>'id')::uuid, v_uid,
    (r->>'routine_id')::uuid,
    (r->>'day')::date,
    (r->>'completed_at')::timestamptz,
    (r->>'scheduled_start_min')::smallint,
    (r->>'scheduled_end_min')::smallint,
    coalesce((r->>'created_at')::timestamptz, now())
  from jsonb_array_elements(v_routine_logs) as r;
  get diagnostics v_n = row_count;
  v_counts := v_counts || jsonb_build_object('routine_logs', v_n);

  insert into public.time_blocks
    (id, user_id, day, title, start_min, end_min, created_at)
  select
    (r->>'id')::uuid, v_uid,
    (r->>'day')::date,
    r->>'title',
    (r->>'start_min')::smallint,
    (r->>'end_min')::smallint,
    coalesce((r->>'created_at')::timestamptz, now())
  from jsonb_array_elements(v_time_blocks) as r;
  get diagnostics v_n = row_count;
  v_counts := v_counts || jsonb_build_object('time_blocks', v_n);

  insert into public.work_windows
    (id, user_id, day, start_min, end_min, created_at)
  select
    (r->>'id')::uuid, v_uid,
    (r->>'day')::date,
    (r->>'start_min')::smallint,
    (r->>'end_min')::smallint,
    coalesce((r->>'created_at')::timestamptz, now())
  from jsonb_array_elements(v_work_windows) as r;
  get diagnostics v_n = row_count;
  v_counts := v_counts || jsonb_build_object('work_windows', v_n);

  insert into public.notes
    (id, user_id, day, body, color, x, y, rotation, z, created_at, updated_at)
  select
    (r->>'id')::uuid, v_uid,
    (r->>'day')::date,
    coalesce(r->>'body', ''),
    coalesce(r->>'color', 'blue'),
    coalesce((r->>'x')::real, 0),
    coalesce((r->>'y')::real, 0),
    coalesce((r->>'rotation')::real, 0),
    coalesce((r->>'z')::integer, 0),
    coalesce((r->>'created_at')::timestamptz, now()),
    now()
  from jsonb_array_elements(v_notes) as r;
  get diagnostics v_n = row_count;
  v_counts := v_counts || jsonb_build_object('notes', v_n);

  insert into public.day_logs
    (id, user_id, day, wrapped_at, reflection)
  select
    (r->>'id')::uuid, v_uid,
    (r->>'day')::date,
    (r->>'wrapped_at')::timestamptz,
    r->>'reflection'
  from jsonb_array_elements(v_day_logs) as r;
  get diagnostics v_n = row_count;
  v_counts := v_counts || jsonb_build_object('day_logs', v_n);

  -- After `projects`: the composite ownership key needs the project to exist.
  insert into public.monthly_focus
    (id, user_id, project_id, year, month, items, important, completed, created_at, updated_at)
  select
    (r->>'id')::uuid, v_uid,
    (r->>'project_id')::uuid,
    (r->>'year')::smallint,
    (r->>'month')::smallint,
    coalesce(
      (select array_agg(i order by ordinality)
         from jsonb_array_elements_text(
           coalesce(nullif(r->'items', 'null'::jsonb), '[]'::jsonb)
         ) with ordinality as t(i, ordinality)),
      '{}'::text[]
    ),
    coalesce(
      (select array_agg(b::boolean order by ordinality)
         from jsonb_array_elements_text(
           coalesce(nullif(r->'important', 'null'::jsonb), '[]'::jsonb)
         ) with ordinality as t(b, ordinality)),
      '{}'::boolean[]
    ),
    coalesce(
      (select array_agg(b::boolean order by ordinality)
         from jsonb_array_elements_text(
           coalesce(nullif(r->'completed', 'null'::jsonb), '[]'::jsonb)
         ) with ordinality as t(b, ordinality)),
      '{}'::boolean[]
    ),
    coalesce((r->>'created_at')::timestamptz, now()),
    now()
  from jsonb_array_elements(v_monthly_focus) as r;
  get diagnostics v_n = row_count;
  v_counts := v_counts || jsonb_build_object('monthly_focus', v_n);

  -- After `projects`: the composite ownership key needs the project to exist.
  -- Before `goal_monthly_focus`/`goal_monthly_kpi`: both need the goal to
  -- exist. `target_label` (0017) is a plain scalar read, never reconstructed.
  insert into public.project_goals
    (id, user_id, project_id, title, sort_order, kpi_label, kpi_target, kpi_unit, target_label, created_at, updated_at)
  select
    (r->>'id')::uuid, v_uid,
    (r->>'project_id')::uuid,
    r->>'title',
    coalesce((r->>'sort_order')::smallint, 0),
    r->>'kpi_label',
    (r->>'kpi_target')::double precision,
    r->>'kpi_unit',
    r->>'target_label',
    coalesce((r->>'created_at')::timestamptz, now()),
    now()
  from jsonb_array_elements(v_project_goals) as r;
  get diagnostics v_n = row_count;
  v_counts := v_counts || jsonb_build_object('project_goals', v_n);

  insert into public.goal_monthly_focus
    (id, user_id, goal_id, project_id, year, month, items, important, completed, created_at, updated_at)
  select
    (r->>'id')::uuid, v_uid,
    (r->>'goal_id')::uuid,
    (r->>'project_id')::uuid,
    (r->>'year')::smallint,
    (r->>'month')::smallint,
    coalesce(
      (select array_agg(i order by ordinality)
         from jsonb_array_elements_text(
           coalesce(nullif(r->'items', 'null'::jsonb), '[]'::jsonb)
         ) with ordinality as t(i, ordinality)),
      '{}'::text[]
    ),
    coalesce(
      (select array_agg(b::boolean order by ordinality)
         from jsonb_array_elements_text(
           coalesce(nullif(r->'important', 'null'::jsonb), '[]'::jsonb)
         ) with ordinality as t(b, ordinality)),
      '{}'::boolean[]
    ),
    coalesce(
      (select array_agg(b::boolean order by ordinality)
         from jsonb_array_elements_text(
           coalesce(nullif(r->'completed', 'null'::jsonb), '[]'::jsonb)
         ) with ordinality as t(b, ordinality)),
      '{}'::boolean[]
    ),
    coalesce((r->>'created_at')::timestamptz, now()),
    now()
  from jsonb_array_elements(v_goal_monthly_focus) as r;
  get diagnostics v_n = row_count;
  v_counts := v_counts || jsonb_build_object('goal_monthly_focus', v_n);

  insert into public.goal_monthly_kpi
    (id, user_id, goal_id, project_id, year, month, value, created_at, updated_at)
  select
    (r->>'id')::uuid, v_uid,
    (r->>'goal_id')::uuid,
    (r->>'project_id')::uuid,
    (r->>'year')::smallint,
    (r->>'month')::smallint,
    (r->>'value')::double precision,
    coalesce((r->>'created_at')::timestamptz, now()),
    now()
  from jsonb_array_elements(v_goal_monthly_kpi) as r;
  get diagnostics v_n = row_count;
  v_counts := v_counts || jsonb_build_object('goal_monthly_kpi', v_n);

  ----------------------------------------------------------------------------
  -- The motto lives on the profile, which the signup trigger already created.
  -- It is updated, never inserted, and only when the backup actually carries
  -- one — a backup with no motto should not blank the profile's.
  ----------------------------------------------------------------------------
  if payload ? 'motto' and jsonb_typeof(payload->'motto') = 'string' then
    update public.profiles
       set motto = payload->>'motto'
     where id = v_uid;
  end if;

  return jsonb_build_object('ok', true, 'counts', v_counts);
end;
$$;

revoke all on function public.restore_backup(jsonb) from public;
grant execute on function public.restore_backup(jsonb) to authenticated;

comment on function public.restore_backup(jsonb) is
  'Transactionally replaces the calling user''s data with the payload. Caller rights; RLS enforced.';
