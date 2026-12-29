# Paper Today — Architecture

A personal daily planner: **one day, one bounded column** — deliberately not an
endless task list. Hebrew-first, RTL throughout, local-only.

> The folder is named `paper-today` and the SQL calls the app `paper-today`.
> That is a leftover from the first design round, which imitated a sheet of A4.
> **That metaphor was deliberately abandoned** — §5 describes the visual
> language that replaced it. Do not reintroduce paper texture, warm colours,
> serif type or a simulated page.

---

## 1. Product model (the part that drives every technical decision)

| Concept | Meaning | Lives where |
| --- | --- | --- |
| **Day** | One calendar day. The Today page *is* the day for `today`. | derived, not a row |
| **Task** | Has a persistent `size` (`big` / `medium` / `small`), a nullable `planned_date` (when I mean to do it) and an optional `due_date` (the deadline). Size is a property of the task, not of the layout. | `tasks` |
| **Backlog** | `planned_date is null`. A real task with no intended day. Visible only in All Tasks — never on Today. | `tasks` |
| **Routine** | A recurring intention. Its template is stored once; each day it produces a check, never a task row. | `routines` + `routine_logs` |
| **Project** | Name, accent colour, one-line description, long-form notes. Active or archived, and nothing else — no milestones, no progress, no dependencies. | `projects` |
| **Goal** | Up to 5 per project: a short named direction, ordered. No status, no due date, no progress, no KPI in the UI (see "Goal KPI"). Once a project has goals, the annual view shows one row per goal instead of one row for the project. | `project_goals` |
| **Goal KPI** | **Data only — no UI.** Annual planning was refocused on Project → Goal → monthly focus actions, and every KPI element (definition editor, target line, monthly chip, measurement field, reserved chip space) was removed from the app. The data is kept: definitions are still loaded and re-saved unchanged with their goal, monthly values are still loaded, and both still travel through backup and restore. Nothing was deleted or repurposed. | definition: columns on `project_goals`; values: `goal_monthly_kpi` |
| **Note** | Sticky note on the day. **Never** a task, never in All Tasks. | `notes` |
| **Schedule block** | A task (or routine) dragged onto the hour rail. It stays on Today and gains a time. | fields on the row |
| **Blocked time** | Meetings, lunch, travel. Occupies time but is not work you tick off — no status, no project, no size. | `time_blocks` |
| **Work window** | When you are available. No title; a day with none has simply not been told yet. | `work_windows` |
| **Monthly focus** | Up to 5 short actions for one project (or one goal) in one month, each optionally marked important (the Pareto heart). One shape (`FocusItem`), one editor, one set of rules for both tables. A planning surface, not a task list — nothing is generated from it and nothing reads it but the annual view. | `monthly_focus` / `goal_monthly_focus` |

Two rules that fall out of this and must never be broken:

1. **Nothing moves by itself.** Unfinished tasks do not roll into tomorrow. A task changes day only when the user says so (`Move to tomorrow`, or the `Wrap Up Day` flow).
2. **Scheduling is decoration, not relocation.** Dragging a task into the Schedule sets `scheduled_start_min`; it does not remove the task from Today.

---

## 2. Stack

- **Next.js 16** (App Router, Turbopack) — routing + future server actions
- **React 19.2** / **TypeScript**
- **Tailwind v4** — CSS-first theming via `@theme` in `globals.css`
- **dnd-kit** — reordering, cross-section size change, later Today → Schedule
- **zustand** — in-memory copy of the signed-in account (no `persist`)
- **Supabase** — Postgres + RLS + auth; the source of truth for all data

### Why zustand now

The Today page is a single dense interactive surface: reorder, resize, inline
add, inline rename, sticky notes, wrap-up. Prop-drilling that through server
components would fight the framework. So the app keeps the whole day in one
client store behind a narrow action API (`addTask`, `setSize`, `moveToDay`, …).
That store is now an in-memory copy of the account rather than a persisted one:
an action updates it immediately and queues the write, so the screen never waits
for the network. **Components never touch storage directly**, which is why the
move to Supabase changed none of them.

---

## 3. Routes

```
/                 → redirect to /today
/today            The day. Only tasks whose planned_date is today.
/tasks            All Tasks. Every open task, grouped
                  overdue / today / tomorrow / upcoming / no date.
/settings         Backup & restore. Manual, local, all-or-nothing.
/projects         The list. Active projects, with an archive drawer.
/projects/[id]    One project: description, long-form notes, and its tasks
                  grouped overdue / today / later / no date.
/schedule         A daily visual planner, not a calendar. Sidebar of the day's
                  planned tasks beside a vertical rail; three independent
                  layers over one minute axis.
/year             The annual map. A rolling 12-month window × projects × up to
                  five focus actions. Not tasks: nothing is generated from it
                  and nothing else reads it. Only projects that have goals
                  appear: each becomes a group label plus one row per goal.
                  See §1 and the Goals note below §4.
```

`/year` is one route holding two surfaces. The matrix is for seeing the
window, the month panel for writing one month of it, and which you get is
decided in CSS by viewport rather than by stored state — so there is no
hydration-time viewport guess. The window and the open month are plain
component state, not URL segments: every route here is dynamic, so routing a
month change would spend a server round trip on something already in memory.
That is the same trade the Schedule makes for its day, and it costs the same
thing — a month is not linkable, and the browser's back button leaves the page
instead of closing the panel, which is why the way back is drawn on screen
rather than implied.

**The 12 visible months are a rolling window, not a fixed calendar year.**
Before, the matrix always showed January–December of one year, which meant
opening the view in November or December left almost nothing to plan forward
into without switching years entirely. Now the window is anchored on whichever
month is first, and shifts by one month at a time in either direction, so it
can straddle a year boundary at any point, not just at its ends.

The default anchor is 2 months back from the current month, not the current
month itself — the window is [current − 2 … current + 9]. A version that put
the current month first was tried and shipped briefly; it read as forward-only
planning with nothing behind it, and a goal you're mid-way through in, say,
November needs September and October in view to make sense of, not just nine
months of runway ahead. Two months of trailing context was enough to place a
goal in progress without giving up most of the view's actual job, which is
still looking ahead — 9 of the 12 months still are. "היום" resets to this same
anchor, not to a current-month-first window; `YearHeader`'s `isCurrent` prop
means "at the default anchor," which is why it's computed against
`defaultWindowStart` rather than against today's own month. The header shows the visible range instead of a bare year — `shortMonthName`
for each end plus both years when they differ, one year when the window
happens to land on a single calendar one — and each month column carries its
own (year, month) pair rather than assuming a shared year, so a focus cell
is always read from its actual calendar month regardless of where in the
window it happens to sit.

**The matrix is sized to be read, not to fit.** A month column is 160px and
twelve of them do not fit on any real desktop — that is the point. The first
version picked 86px precisely so all twelve *would* fit, and paid for it in
the thing the screen exists for: focus items broke across three or four lines,
and the year read as a block of fragments. Seeing twelve
months at once was never the goal; nobody plans a whole year in one glance,
they read a stretch of it. So 160px is chosen from the viewport backwards —
the 1520px shell minus the 176px project column is 8.4 columns, and a 1440px
laptop gets 7.6 — and the rest of the year is a sideways scroll away. The
width lives in exactly one place, the table's `min-w-[2096px]` (176 + 12×160);
`table-fixed` derives the columns from it, so there is no per-column width
class to fall out of step. The scrollbar itself is hidden (`.no-scrollbar` in
`globals.css` — three declarations, since Firefox, WebKit and legacy Edge each
need a different one), which hides only the bar: wheel, trackpad, touch and
keyboard scrolling are untouched. That is safe *here* specifically because the
scroll is signposted twice over by the header's month arrows and by columns
running off the edge.

**The current month is marked as a *column*, not as a set of cells.** It
carries the `blue-soft` tint it always had, plus a 1px `blue/40` outline — the
same hue as its own header title, so the tint, the title and the line read as
one thing. The mechanism matters because the table is `border-separate`: every
cell in the column contributes only its two *side* edges, the `<thead>` cell
adds the single top, and the table's final row adds the single bottom, which
is what makes one continuous frame instead of twelve stacked boxes each with
its own horizontal rules. The project-header bands have to carry the side
edges too — they keep their own grey fill, since a band is a divider between
projects rather than part of any month, but a column that stopped at every
header and restarted below it would be several outlines, not one. `blue/40`
rather than full-strength `blue`, and no shadow or stronger fill: at full
strength a hairline running the height of the table competes with the
focus cards inside the very column it is framing. `table-fixed`
means the added borders cost the column nothing in width — measured identical
in every row, framed or not.

**The window and the month panel's open month are deliberately two
independent pieces of state, not one shared "year" as before.** When the whole
matrix was a fixed year, both surfaces reading the same `year` was harmless —
it was the only context either one had. Once the window can span two calendar
years, keeping them coupled would mean shifting the window by a single month
could silently relocate whichever month the panel had open by a whole year.
So the header's prev/next shift `windowStart` by a month, the month panel's
own prev/next step its own open `(year, month)` by a month (still rolling the
year over at Dec/Jan, exactly as before), and neither one moves the other. See
the comments on `windowStart` in `year-view.tsx` and on `YearHeader` itself.

Today and All Tasks share every task component — the same inline rename, the
same `TaskMenu`, the same metadata — so the two surfaces cannot drift apart.
They live in `components/task/`; the two views only decide layout.

**Task notes live in the existing `detail` column — no new field.** It was
already persisted end to end (DB, mappers, backup/restore, All Tasks search)
but only surfaced as a one-line subtitle on Big. Adding a separate `notes`
column would have put two near-identical free-text fields on one card, so
`detail` was widened instead: multi-line (Shift+Enter breaks a line, Enter
still commits, as everywhere else), on Big *and* Medium, clamped at rest to 3
and 2 lines respectively, with the full text shown on click. All Tasks and
the project page (both `TaskRow`) don't print notes at all — a long list
would stop being a list — and instead give Big/Medium rows a note button that
opens them under that one task; the button stays visible when a note exists.
Small has no notes field anywhere, but a resized task keeps its notes.
`EditableText`'s `multiline` mode is also what lets a note be *cleared*: a
single-line field ignores an empty commit (a title can't be empty), which
had quietly made the old subtitle impossible to delete.

`TaskMenu`'s project picker offers `activeProjects(...)` only — an archived
project is somewhere a task's history can point, not somewhere a new
assignment should go. The one exception is the task's *own current* project,
appended even if it has since been archived, labeled with a `(בארכיון)` suffix
so the chip still reads as a fact about this task rather than a live choice.
Without it, opening the menu on such a task would either drop that project
from view entirely (making the assignment unreadable in the one place it's
edited) or reassign it the moment anyone touched the menu — silently losing
data the task actually has. The chip is computed from the task's live
`projectId`, not cached, so reassigning away from the archived project simply
drops the chip on the next render, same as any other field.

Nav is a row of soft pills above the column; the active one is a raised white
surface and nothing more.

---

## 4. Directory layout

```
src/
  app/
    layout.tsx            fonts, lang="he" dir="rtl"
    page.tsx              redirect → /today
    today/page.tsx        server shell, renders <TodayView/>
    schedule|tasks|projects/page.tsx   server shells for their views
    projects/[id]/page.tsx one project
    settings/page.tsx     backup & restore
    globals.css           @theme tokens, elevations, motion
  components/
    shell/                AppShell (wide variant for Schedule), NavTabs
                          (UnbuiltPage is a leftover — no longer imported)
    task/                 shared by both views: EditableText, TaskMenu, meta
    today/                TodayView + its cards, composers, notes, wrap-up
    tasks/                AllTasksView, TaskRow, FilterBar
    projects/             ProjectsView, ProjectView, colour, notes,
                          ProjectGoals, LegacyProjectFocus
    schedule/             ScheduleView, Timeline, RailBlock, sidebar, hours
    year/                 YearView, AnnualMatrix, MonthFocus, FocusEditor,
                          YearHeader
    settings/             BackupPanel, ImportPanel
    ui/                   Checkbox, Popover, Section — dumb primitives
  lib/
    types.ts              domain types — the contract with the DB
    copy.ts               every user-facing string, Hebrew
    date.ts               day keys ('YYYY-MM-DD'), he locale formatting
    schedule.ts           pure minute/pixel maths, intervals, lanes, capacity
    palette.ts            project accent classes — plain data, no cycles
    cn.ts
    mock/seed.ts          realistic mock day, generated against today's date
    store/day-store.ts    in-memory account state; each action queues its write
    supabase/             clients, repository, mappers, ids, write queue, loader
    migration/            the one-time localStorage import
```

### The seam

```
  read   components ◀── useDayStore() ◀── account.ts ◀── repository ◀── Supabase
  write  action ──▶ set() ──▶ write-queue ──▶ repository ──▶ Supabase
                    (instant)  (FIFO, session-bound, one in flight)
```

Every mutation was already shaped like a row update (`{ id, patch }`), and every
ordering operation already wrote a fractional `order` — the same value the
`sort_order double precision` column expects. That is why the swap touched no
component: the seam held.

The queue is **not** a sync engine. One request in flight, strict FIFO, one
retry, and every job carries the user id it was queued for — re-checked against
the live session immediately before it is sent, so a write can never land in an
account other than the one that made it. There is no debounce, no offline
buffer and no realtime.

### One definition of "persistent"

`PersistedSlice` + `persistedSlice()` in the store remain the single answer to
"what is this app's data". The backup export, the restore payload and the
one-time import all read through it, so a field added to the store cannot end up
saved but missing from backups — the definitions cannot drift.

Restore validates first and then applies in **one** `set()`, so the store never
observes a half-restored day. Older backups are upgraded through the same
`migratePersisted` chain the store uses; newer ones are refused rather than
guessed at.

### Project goals: two annual-view modes, decided live

Whether a project appears in `AnnualMatrix` at all is never a stored flag — it
is computed on every render from whether `project_goals` has any rows for that
project (`goalsForProject(...).length`). `rowsFor()` builds the whole table's
rows as one flat list up front: a project with goals expands to a header row
plus one row per goal, and **a project with no goals contributes nothing at
all.** Building the list up front is also what lets "is this the table's true
last row" be answered by array index instead of by walking a nested
project → maybe-goals structure.

The empty project used to get a plain row of its own. It was dropped because
of what it cost per project: a name, twelve empty cells and a row of
hairlines, all saying "nothing is planned here" on the screen whose whole job
is showing what *is*. Skipping happens before the header is pushed, so an
empty group band or a stray separator is not something to clean up afterwards
— it is unrepresentable. When *no* project has a goal the matrix renders its
own empty state (`copy.year.noGoalProjects`) rather than a bare header over
nothing; it is deliberately not the `noProjects` message, since "create a
project" is the wrong next step for someone who has five.

This is presentation only. `MonthFocus` still renders a `FocusCard` with a
full editor for every goal-less project, so a project's own monthly focus
items stay visible and editable on the surface that owns them — the filter
removes a row from one view, never a way to reach the data. `AnnualMatrix`
consequently no longer takes the project-level `focus` array at all: the
goal-less row was its only reader.

Existing `monthly_focus` rows are never migrated when a project's first goal
is created. They stop appearing in the annual view (which now only asks each
project's goals for content) and become visible again only in
`LegacyProjectFocus`, on the project's own screen — where the only actions are
an explicit move to a chosen goal (`moveMonthlyFocusToGoal`, which refuses
outright rather than merging if the destination already has content) or an
explicit delete. Nothing does this automatically.

### Monthly focus actions: five per cell, each optionally important and/or completed

Both focus tables (`monthly_focus` for a goal-less project, `goal_monthly_focus`
for a goal) hold the same thing: an ordered list of 1–5 `FocusItem`s
(`{ text, important, completed }`). The cap is `MAX_FOCUS_ITEMS` in `types.ts` and the
`*_items_bounded` CHECKs in the database (`0019` raised both from 3); the
editor hides its add button at the cap and says why. All cleaning, comparing
and row mapping goes through `src/lib/focus-items.ts`, so the two tables can't
grow two slightly different rule sets, and both render through the one
`FocusEditor`.

**Importance** is the Pareto mark: on/off, any number per cell, and it never
reorders anything. In the database it is a parallel `important boolean[]`
column next to `items` (`0019`): either empty (`'{}'` — "nothing marked",
which is what every pre-`0019` row reads as) or exactly one flag per item,
enforced by `*_important_aligned` and `*_important_no_nulls`. The client
always writes both arrays together in one upsert, one flag per item, so a
reorder or delete can't leave a flag on the wrong action. Not encoded into the
text, not `jsonb` objects, not an index list — see `0019`'s header for why.

The editor's toggle is the task app's own `ImportantHeart` (with a focus-worded
`label`), so "important" looks the same everywhere: filled rose when marked,
hover/focus-revealed outline otherwise, always visible on touch. A marked
action — the editor row and the matrix card alike — gets `--color-rose-soft`
fill and a `--color-rose-line` hairline (opaque tokens, so the tint doesn't
turn lavender on the current month's blue column), with the same size,
padding, type and dark secondary text as an unmarked one. In the matrix the
heart sits inline at the start of the card's text and is decorative; the
cell's screen-reader label appends "(חשוב)" to marked actions.

**Completion** is the crown: "this action is done." Same shape as importance
in every layer — a parallel `completed boolean[]` column (`0021`, empty or
aligned, no NULLs), written together with `items` and `important` in one
upsert — and fully independent of it: an action can be important, completed,
both, or neither, and neither mark ever reorders the list. The toggle is
`CompletedCrown` (`focus-marks.tsx`), `ImportantHeart`'s sibling with the same
size and reveal rules, sitting right after the heart. A completed action gets
the gold surface (`gold-soft` fill, `gold-line` hairline, a `gold`-filled
crown outlined in `gold-deep`); when it is also important, gold wins the
surface and the heart stays beside the crown. No strikethrough and no fade —
a finished action is a win, not something crossed out. `focus-marks.tsx` owns
the surface rule and the inline icons, so the editor, the matrix cards and
the Project screen's legacy list can't drift apart; the matrix cell's
screen-reader label appends "(חשוב, הושלם)" as applicable.

Matrix cells reserve nothing above their cards any more: the first card
starts at the cell's top padding in every cell.

**Goal and project titles show in full.** The frozen name column never
truncates: a long title wraps onto as many lines as it needs and its row grows
with it, while the column keeps its 176px (`table-fixed` takes widths from the
header row, never from content), so the matrix gains no horizontal overflow.
The base direction stays the page's RTL, so mixed Hebrew/English titles keep
start alignment; the project accent sits on the first line; and a hyphenated
Hebrew prefix ("ו-LinkedIn") is kept on one line by a display-only word joiner
(`keepPrefixAttached`) — stored titles are never changed.

**Two click targets in the matrix.** A month *header* opens the full month
panel (every project and goal, as before). A goal × month *cell*, empty or
not, opens `FocusCellDialog`: a compact editor for exactly that goal and
month, holding the same `FocusEditor` and the same `setGoalMonthlyFocus`
write, with "פעולה" wording via the editor's `labels` prop (the month
panel keeps its own). It is rendered beside the matrix, not instead of it, so
the matrix never unmounts — the horizontal scroll and the 12-month window are
untouched by opening and closing it, and every commit shows in the matrix
immediately. A centred card from `sm` up, a bottom sheet on phones. Every
close path blurs the focused field first, so typed text commits; Escape
first reverts the line being typed, then closes.

### KPI: data kept, UI removed

Goal KPIs (definition columns on `project_goals`, values in
`goal_monthly_kpi`) no longer appear anywhere in the app. Removing them was a
UI-only change, deliberately: the store still loads `goal.kpi` and
`goalMonthlyKpi`, `updateGoal`/`reorderGoals` still write the whole goal row
(KPI columns unchanged), `deleteGoal`'s undo still restores KPI values, and
backups still carry both. That last point is load-bearing — a backup is built
from what the store has loaded and `restore_backup` deletes before it
inserts, so if the app stopped *loading* KPI data, a backup→restore cycle
would silently erase it. Bringing KPIs back later is a UI job only.

## 5. Visual language — clean futuristic soft

Cool, light, airy, restrained colour. Explicitly **not** paper, not editorial,
not a corporate dashboard. There is no texture, no warm hue, no gradient, no
glass, and no simulated A4. The day stays bounded because the column is
bounded, not because it imitates a physical page.

| Token | Value | |
| --- | --- | --- |
| canvas | `#F5F7FA` | page |
| surface | `#FFFFFF` | cards |
| text / text-2 / text-3 | `#1F2937` / `#6B7280` / `#9CA3AF` | |
| line / line-soft | `#E5E7EB` / `#EEF1F6` | hairlines only |
| blue / purple / teal / green | `#3B82F6` / `#8B5CF6` / `#14B8A6` / `#22C55E` | accent, never fill |

Type is **Rubik** for headings and Big-task titles, **Assistant** for
everything else — chosen over Inter/Manrope because both carry Hebrew *and*
Latin from the same hand, so a Hebrew task with a `9:30` on it doesn't look
spliced. No italics anywhere.

**Visual hierarchy** is carried by four things at once, not just font size:
block size, surrounding whitespace, elevation, and whether the row is a card at
all.

```
BIG      white card · 1 per row · 28px/600 Rubik · 28px padding · blue-lit shadow
MEDIUM   white card · 2 per row · 16px/500 · hairline border · almost flat
ROUTINE  bare row   · 2 columns · 14px · round teal checkbox + repeat glyph
SMALL    bare row   · 2 columns · 14px · no card, project shown as a dot only
```

Sections are separated by **whitespace and a coloured dot**, never by a rule
across the width — a long horizontal line is the single strongest cue that you
are looking at a printed document.

**Completion** is opacity plus a green fill in the checkbox plus a thin
strikethrough. Satisfying, not loud.

**Inline entry, never a modal.** Each section ends in a ghost line
(`+ כתוב משימה גדולה…`). Clicking it turns the line into a bare, borderless
input with the section's own typography — you write at the place the thing will
live. `Enter` commits and keeps the line open for the next one; `Esc` or an
empty blur closes it.

### The Schedule is three layers, not a calendar

The rail is one minute axis with three **independent** interval sets drawn over
it, none of which joins to another:

```
work_windows   background tint · availability      z 0
time_blocks    meetings, lunch, travel             z 10
tasks/routines the blocks you tick off             z 20
current time   only when the selected day is today z 40
```

That layering is what kept the task model untouched: adding availability and
blocked time required **zero changes to `tasks`**.

- **Geometry lives in `lib/schedule.ts`**, not in components — minutes⇄pixels,
  interval merging/inversion, lane packing for overlaps, and the capacity sums.
  It is pure, so the maths can be corrected without touching the UI.
- **Lines every 30 minutes, snapping every 15.** The visual grid and the
  interaction grid are deliberately different resolutions.
- **A block is drawn a few pixels shorter than its span.** Two blocks that
  touch — one ending exactly where the next begins — would otherwise share an
  edge and read as a single shape. The sliver comes off the *bottom*, so a
  block still starts level with its own minute and the grid line. Visual only:
  `blockHeight()` in `lib/schedule.ts`, no stored time touched, and every kind
  on the rail goes through it, so task, routine and blocked time all separate
  the same way.
- **A new block's length is a creation default only** (30 min for a small task,
  60 otherwise). Nothing is written to the task: it still has no duration, and
  a block's length is always `end - start`.
- **Resizing is raw pointer events, not dnd-kit.** It only needs a vertical
  delta, and keeping it separate stops it fighting the drag context that moves
  the block.
- **Conflicts warn, never block.** A task dropped outside work hours or across a
  meeting still lands; it just carries a small amber mark.

### RTL is the layout, not a coat of paint

`<html lang="he" dir="rtl">`, and every directional style is logical rather
than physical: `ms/me`, `ps/pe`, `start/end`, `text-start`. Consequences worth
knowing:

- Drag handles sit in the **inline-start** margin, which is the right in
  Hebrew. `AppShell` carries `px-7` on phones purely so that gutter exists.
- Card accent strips use `start-0`, so they run down the right edge.
- Sticky-note `x` is stored as a fraction **from the inline-start edge**, so a
  drag to the left *increases* it; `NotesArea` flips the delta by direction and
  the note clamps its own position at render as well as on drop.
- Times and ranges (`9:30–11:00`) are wrapped in `.ltr-run`
  (`direction: ltr; unicode-bidi: isolate`) so bidi can't reorder them.
- Every string lives in `lib/copy.ts`. Swapping that file is what a second
  language would need — nothing is hardcoded in a component.

**Cross-section drag = size change.** dnd-kit runs one `DndContext` over the
three task sections. Dragging a card from Medium into Big rewrites
`task.size = 'big'` — which is exactly what "size is persistent" means. Live
preview happens in `onDragOver`, commit in `onDragEnd`.

**Notes are a separate `DndContext`** with free x/y translation clamped to the
notes area, so sticky notes never interact with task sortables. `rotation` is
still on the model but is no longer expressed — a tilted note reads as paper.

**Wrap Up Day** is a deliberate end-of-day flow: it lists what is still open and
asks for a decision per task (tomorrow / archive / leave it). It is the *only*
thing that moves work between days in bulk, and the user drives every choice.

---

## 6. Status

| Scope | Status |
| --- | --- |
| Today page: full interaction, notes, wrap-up | **done** |
| Visual language: clean futuristic soft, Hebrew + RTL | **done** |
| All Tasks: `planned_date` / `due_date`, backlog, filters | **done** |
| Projects: colour, description, notes, archive, project page | **done** |
| Schedule: hour rail, availability, blocked time, capacity | **done** |
| Local backup & restore (Settings) | **done** |
| Routine recurrence engine | **done** |
| Recurring weekly work hours | **remaining** |
| Supabase: schema, RLS, auth | **done, verified end to end** |
| Supabase persistence + real-data migration | **done, verified end to end** |
| Annual view (`/year`, `monthly_focus`) | **done, applied** |
| Project goals (`project_goals`, `goal_monthly_focus`) | **done, applied** |
| Goal KPI (definition on the goal, monthly values in `goal_monthly_kpi`) | data layer kept, **UI removed**; `0014`–`0018` applied |
| Monthly focus: 5 actions + importance (`0019`, `0020`) | **done, applied** |
| Monthly focus: completed crown (`0021`, `0022`) | **done, applied** |

Schedule was built after All Tasks deliberately: without a backlog, any task not
assigned to today effectively disappeared, which made planning impossible and
made a calendar premature.

Auth and Supabase were deliberately built last: doing them earlier would have
frozen UX decisions that were still moving, and would have meant migrating a
data model that had not settled.

### Settled decisions

**Routines are schedulable.** They consume real time, so they drop onto the
hour rail alongside tasks and get a block of their own: `routine_logs` carries
`scheduled_start_min` / `scheduled_end_min`, the same pair a task uses, and the
rail iterates the two shapes over one minute axis. A routine block stays
*visually distinguishable*: same block geometry as a task, plus the quiet
repeat glyph the Today page already uses on routine lines. Subtle, not a
second colour scheme.

**One time block per task, for now.** Confirmed as an MVP constraint rather
than an oversight: `scheduled_start_min` stays a field on the row and there is
no `schedule_blocks` child table. Split scheduling waits for evidence that it
is actually needed — see decision 6 in `SCHEMA.md` for what that migration
would cost.
