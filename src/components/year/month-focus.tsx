"use client";

/**
 * One month, every project, room to write.
 *
 * This is the working surface — the matrix is the map. It is also the phone's
 * default view, because twelve columns on a 360px screen would be a compressed
 * desktop layout rather than a mobile one. Sharing one component for both
 * means the mobile "project header, goals beneath it" requirement and the
 * desktop panel are the same code, not two things that can drift apart.
 *
 * A project with no goals renders exactly the single card it always has. A
 * project with goals renders as a plain group label — no card, no editor of
 * its own — followed by one small card per goal. That split is read live off
 * `goals`, not stored anywhere, so a project that loses its last goal falls
 * straight back to its own card with whatever `monthly_focus` it already had,
 * untouched the whole time.
 *
 * Both kinds of card hold the very same `FocusEditor` — up to five actions,
 * each with its own importance heart — so a goal-less project's month and a
 * goal's month follow one set of rules.
 *
 * No KPI field. Monthly KPI measurements (`GoalMonthlyKpi`) are no longer
 * part of the annual planning UI; the data is still loaded, kept and backed
 * up untouched (see `docs/ARCHITECTURE.md`), it is simply not shown here.
 */
import { CalendarRange, ChevronLeft, ChevronRight } from "lucide-react";

import { PROJECT_DOT } from "@/lib/palette";
import {
  focusItems,
  goalFocusItems,
  goalsForProject,
  useDayStore,
} from "@/lib/store/day-store";
import { monthName } from "@/lib/date";
import { copy } from "@/lib/copy";
import { cn } from "@/lib/cn";
import type { GoalMonthlyFocus, MonthlyFocus, Project, ProjectGoal } from "@/lib/types";

import { FocusEditor } from "./focus-editor";

export function MonthFocus({
  projects,
  focus,
  goals,
  goalMonthlyFocus,
  year,
  month,
  isCurrentMonth,
  onPrevMonth,
  onNextMonth,
  onShowYear,
}: {
  projects: Project[];
  focus: MonthlyFocus[];
  goals: ProjectGoal[];
  goalMonthlyFocus: GoalMonthlyFocus[];
  year: number;
  month: number;
  isCurrentMonth: boolean;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onShowYear: () => void;
}) {
  const setMonthlyFocus = useDayStore((s) => s.setMonthlyFocus);
  const setGoalMonthlyFocus = useDayStore((s) => s.setGoalMonthlyFocus);

  return (
    <section className="mt-6">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex items-center gap-1">
          {/* RTL: previous is to the right. */}
          <NavButton label={copy.year.prevMonth} onClick={onPrevMonth}>
            <ChevronRight size={18} strokeWidth={1.8} />
          </NavButton>

          <h2
            className={cn(
              "min-w-[7.5rem] text-center font-display text-[1.25rem] font-semibold tracking-[-0.015em] sm:text-[1.5rem]",
              isCurrentMonth ? "text-blue" : "text-text",
            )}
          >
            {monthName(month)}
          </h2>

          <NavButton label={copy.year.nextMonth} onClick={onNextMonth}>
            <ChevronLeft size={18} strokeWidth={1.8} />
          </NavButton>
        </div>

        {/* The way back, always on screen. The browser's back button leaves the
            page rather than closing this panel — see the note in year-view. */}
        <button
          type="button"
          onClick={onShowYear}
          className={cn(
            "flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border border-line bg-surface px-3.5",
            "shadow-flat text-[13px] font-medium text-text-2 transition-colors",
            "hover:border-blue/35 hover:text-blue sm:min-h-0 sm:py-1.5",
          )}
        >
          <CalendarRange size={15} strokeWidth={1.8} />
          {copy.year.backToYear}
        </button>
      </div>

      {projects.length === 0 ? (
        <p className="mt-10 text-center text-[13.5px] text-text-3">
          {copy.year.noProjects}
          <span className="mt-1 block text-[12.5px]">{copy.year.noProjectsHint}</span>
        </p>
      ) : (
        <div className="mt-5 space-y-5">
          {projects.map((project) => {
            const mine = goalsForProject(goals, project.id);

            if (mine.length === 0) {
              return (
                <FocusCard key={project.id} color={project.color} title={project.name}>
                  <FocusEditor
                    cellKey={`project:${project.id}:${year}:${month}`}
                    items={focusItems(focus, project.id, year, month)}
                    onCommit={(next) => setMonthlyFocus(project.id, year, month, next)}
                  />
                </FocusCard>
              );
            }

            return (
              <div key={project.id}>
                {/* A label, not a card — the project itself carries no editor
                    once it has goals. */}
                <div className="flex items-center gap-2 px-0.5">
                  <span className={cn("h-3 w-3 shrink-0 rounded-full", PROJECT_DOT[project.color])} />
                  <h3 className="truncate text-[13px] font-medium text-text-2" title={project.name}>
                    {project.name}
                  </h3>
                </div>

                <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {mine.map((goal) => (
                    <FocusCard
                      key={goal.id}
                      color={project.color}
                      // Lighter than the project's own strip — the colour still
                      // says "which project," but the goal is the row here, so
                      // the full-strength accent belongs to the label above,
                      // not repeated at equal weight on every goal beneath it.
                      accentOpacity="opacity-50"
                      title={goal.title}
                    >
                      <FocusEditor
                        cellKey={`goal:${goal.id}:${year}:${month}`}
                        items={goalFocusItems(goalMonthlyFocus, goal.id, year, month)}
                        onCommit={(next) => setGoalMonthlyFocus(goal.id, year, month, next)}
                      />
                    </FocusCard>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function FocusCard({
  color,
  title,
  accentOpacity,
  children,
}: {
  color: Project["color"];
  title: string;
  accentOpacity?: string;
  children: React.ReactNode;
}) {
  return (
    <article className="relative overflow-hidden rounded-xl border border-line-soft bg-surface px-4 py-3.5">
      <span
        className={cn("absolute inset-y-0 start-0 w-[3px]", PROJECT_DOT[color], accentOpacity)}
      />
      <h3 className="truncate text-[14px] font-medium text-text" title={title}>
        {title}
      </h3>
      {children}
    </article>
  );
}

function NavButton({
  children,
  label,
  onClick,
}: {
  children: React.ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg text-text-3 transition-colors hover:bg-surface hover:text-text-2 sm:h-9 sm:w-9"
    >
      {children}
    </button>
  );
}
