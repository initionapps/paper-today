-- 0019 — monthly focus: up to five actions per cell, and an importance flag
-- on each one. Applies identically to `monthly_focus` (a goal-less project's
-- own cell) and `goal_monthly_focus` (a goal's), so the two tables keep one
-- set of rules, exactly as they have since `0010` copied `0007`'s checks.
--
-- Additive only. No row is rewritten, no value reinterpreted, nothing dropped
-- except the one CHECK whose bound changes.
--
-- WHY A PARALLEL ARRAY, NOT A NEW ITEM SHAPE
--
-- `items` stays `text[]`, untouched. Importance goes beside it as
-- `important boolean[]`, one flag per action, in the same order. The
-- alternatives were worse in specific ways:
--
--   * a marker inside the text ("★ …") — every reader would have to strip it,
--     and an action that genuinely starts with that character becomes
--     ambiguous;
--   * converting `items` to `jsonb` objects — rewrites every existing row and
--     every reader at once, for a single boolean;
--   * an index list of the important positions — every reorder or delete
--     would have to renumber it, which is exactly where silent drift lives.
--
-- A parallel array moves with its items for free as long as both are written
-- together, which the client always does (one upsert of the whole row). The
-- `_important_aligned` check below is what makes "written together" an engine
-- guarantee rather than a hope.
--
-- EMPTY MEANS "NOTHING MARKED"
--
-- The default is `'{}'`, not an array of falses, because a column default
-- cannot see how long `items` is. So the rule is: `important` is either empty
-- (no action in this cell is marked) or exactly as long as `items`. Every row
-- that exists today gets `'{}'` and is valid immediately — no backfill, no
-- table rewrite.

-- ------------------------------------------------------------ monthly_focus

alter table monthly_focus drop constraint monthly_focus_items_bounded;

-- `coalesce` stays load-bearing, for the reason `0007` gives: without it an
-- empty array's NULL length would pass the check.
alter table monthly_focus add constraint monthly_focus_items_bounded
  check (coalesce(array_length(items, 1), 0) between 1 and 5);

alter table monthly_focus add column important boolean[] not null default '{}';

-- Empty, or one flat flag per item. `array_ndims` is checked on the non-empty
-- branch for the same reason `_items_flat` exists: a nested array's
-- cardinality counts every element, so `{{t,f},{t,f}}` would otherwise "align"
-- with four items.
alter table monthly_focus add constraint monthly_focus_important_aligned
  check (
    cardinality(important) = 0
    or (array_ndims(important) = 1 and cardinality(important) = cardinality(items))
  );

-- A NULL flag is neither important nor not; refuse it rather than let every
-- reader decide. `array_position` searches with IS NOT DISTINCT FROM, so it
-- does find NULLs, and it returns NULL — passing — for an empty array.
alter table monthly_focus add constraint monthly_focus_important_no_nulls
  check (array_position(important, null) is null);

-- ------------------------------------------------------- goal_monthly_focus

alter table goal_monthly_focus drop constraint goal_monthly_focus_items_bounded;

alter table goal_monthly_focus add constraint goal_monthly_focus_items_bounded
  check (coalesce(array_length(items, 1), 0) between 1 and 5);

alter table goal_monthly_focus add column important boolean[] not null default '{}';

alter table goal_monthly_focus add constraint goal_monthly_focus_important_aligned
  check (
    cardinality(important) = 0
    or (array_ndims(important) = 1 and cardinality(important) = cardinality(items))
  );

alter table goal_monthly_focus add constraint goal_monthly_focus_important_no_nulls
  check (array_position(important, null) is null);
