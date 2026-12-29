"use client";

/**
 * Up to `MAX_GOALS` short directions inside a project. This is where a
 * project switches — live, not by a stored flag — between the annual view's
 * two modes: with none, the project keeps its own single row; with any, the
 * project becomes a group label and each goal gets a row of its own. See
 * `goalsForProject` and the note at the top of `annual-matrix.tsx`.
 *
 * Delete has no confirmation dialog, matching every other destructive action
 * in this app (`deleteTask`, `archiveProject`): it applies immediately and
 * the store's one-shot undo — cascading the goal's own monthly focus back in
 * with it — is what makes that safe rather than a modal.
 *
 * No KPI editor. A goal may still carry a KPI definition (`goal.kpi`) from
 * before KPIs were taken out of annual planning; it is kept, saved and backed
 * up exactly as it was — `updateGoal` and `reorderGoals` write the whole
 * goal row, KPI columns included, unchanged — it is just no longer shown or
 * edited anywhere. See `docs/ARCHITECTURE.md`.
 */
import { ChevronDown, ChevronUp, X } from "lucide-react";

import { InlineComposer } from "@/components/today/inline-composer";
import { EditableText } from "@/components/task/editable-text";
import { PROJECT_DOT } from "@/lib/palette";
import { goalsForProject, useDayStore } from "@/lib/store/day-store";
import { MAX_GOALS } from "@/lib/types";
import { copy } from "@/lib/copy";
import { cn } from "@/lib/cn";
import type { PaletteColor } from "@/lib/types";

export function ProjectGoals({ projectId, color }: { projectId: string; color: PaletteColor }) {
  const goals = useDayStore((s) => s.goals);
  const addGoal = useDayStore((s) => s.addGoal);
  const updateGoal = useDayStore((s) => s.updateGoal);
  const deleteGoal = useDayStore((s) => s.deleteGoal);
  const reorderGoals = useDayStore((s) => s.reorderGoals);

  const mine = goalsForProject(goals, projectId);

  const move = (id: string, delta: number) => {
    const ids = mine.map((g) => g.id);
    const index = ids.indexOf(id);
    const to = index + delta;
    if (to < 0 || to >= ids.length) return;
    [ids[index], ids[to]] = [ids[to], ids[index]];
    reorderGoals(projectId, ids);
  };

  return (
    <section>
      <h2 className="text-[12px] font-semibold tracking-[0.05em] text-text-2">
        {copy.projects.goals.title}
        {mine.length > 0 && (
          <span className="ms-2 font-normal tabular-nums text-text-3">
            {copy.projects.goals.countOf(mine.length, MAX_GOALS)}
          </span>
        )}
      </h2>
      <p className="mt-1.5 text-[12.5px] leading-relaxed text-text-3">{copy.projects.goals.hint}</p>

      {mine.length > 0 && (
        <ul className="shadow-flat mt-4 overflow-hidden rounded-2xl border border-line-soft bg-surface">
          {mine.map((goal, i) => (
            <li
              key={goal.id}
              className={cn("group/goal px-4 py-3", i > 0 && "border-t border-line-soft")}
            >
              <div className="flex items-center gap-2.5">
                <span className={cn("h-3 w-3 shrink-0 rounded-full", PROJECT_DOT[color])} />

                <EditableText
                  value={goal.title}
                  onCommit={(title) => updateGoal(goal.id, title)}
                  ariaLabel={copy.a11y.goalTitle}
                  className="min-w-0 flex-1 text-[14px] text-text"
                />

                <span className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-focus-within/goal:opacity-100 group-hover/goal:opacity-100 no-hover:opacity-100">
                  <IconButton
                    label={copy.projects.goals.moveUp}
                    onClick={() => move(goal.id, -1)}
                    disabled={i === 0}
                  >
                    <ChevronUp size={14} strokeWidth={2} />
                  </IconButton>
                  <IconButton
                    label={copy.projects.goals.moveDown}
                    onClick={() => move(goal.id, 1)}
                    disabled={i === mine.length - 1}
                  >
                    <ChevronDown size={14} strokeWidth={2} />
                  </IconButton>
                  <IconButton label={copy.projects.goals.remove} onClick={() => deleteGoal(goal.id)}>
                    <X size={14} strokeWidth={2} />
                  </IconButton>
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}

      {mine.length < MAX_GOALS ? (
        <div
          className={cn(
            "shadow-flat mt-3 rounded-2xl border border-line-soft bg-surface py-1",
            mine.length === 0 && "mt-4",
          )}
        >
          <div className="px-4">
            <InlineComposer
              variant="small"
              prompt={copy.projects.goals.add}
              onAdd={(title) => addGoal(projectId, title)}
            />
          </div>
        </div>
      ) : (
        <p className="mt-3 text-[12.5px] text-text-3">{copy.projects.goals.max}</p>
      )}
    </section>
  );
}

function IconButton({
  children,
  label,
  onClick,
  disabled,
}: {
  children: React.ReactNode;
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "flex h-8 w-7 items-center justify-center rounded-md transition-colors",
        disabled
          ? "cursor-default text-text-3/30"
          : "cursor-pointer text-text-3 hover:bg-canvas hover:text-text-2",
      )}
    >
      {children}
    </button>
  );
}
