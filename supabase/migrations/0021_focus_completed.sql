-- 0021 — monthly focus: a "completed" flag on each action, beside `important`.
--
-- Exactly the shape `0019` gave `important`, for exactly the same reasons
-- (see that file's header): a parallel `boolean[]` next to `items`, never a
-- marker encoded into the text, never a rewrite of `items` into objects.
-- Applied identically to `monthly_focus` and `goal_monthly_focus`, so the two
-- tables keep one set of rules.
--
-- Additive only: one column and two CHECKs per table. No row is rewritten,
-- nothing is dropped, `items` and `important` are untouched.
--
-- EMPTY MEANS "NOTHING COMPLETED"
--
-- Default `'{}'` — every existing row reads as "no action in this cell is
-- completed", which is what it meant before the column existed, and is valid
-- immediately with no backfill. Otherwise the array holds exactly one flag
-- per item, flat, with no NULLs.
--
-- `completed` and `important` are independent: either may be empty while the
-- other is aligned, and an action may be both. The client always writes both
-- arrays fully aligned with `items` in one upsert, so a reorder or delete
-- carries each action's two flags with it.

-- ------------------------------------------------------------ monthly_focus

alter table monthly_focus add column completed boolean[] not null default '{}';

alter table monthly_focus add constraint monthly_focus_completed_aligned
  check (
    cardinality(completed) = 0
    or (array_ndims(completed) = 1 and cardinality(completed) = cardinality(items))
  );

alter table monthly_focus add constraint monthly_focus_completed_no_nulls
  check (array_position(completed, null) is null);

-- ------------------------------------------------------- goal_monthly_focus

alter table goal_monthly_focus add column completed boolean[] not null default '{}';

alter table goal_monthly_focus add constraint goal_monthly_focus_completed_aligned
  check (
    cardinality(completed) = 0
    or (array_ndims(completed) = 1 and cardinality(completed) = cardinality(items))
  );

alter table goal_monthly_focus add constraint goal_monthly_focus_completed_no_nulls
  check (array_position(completed, null) is null);
