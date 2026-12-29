/**
 * Everything both monthly-focus tables do to a list of `FocusItem`s, in one
 * place — cleaning, comparing, and crossing the database boundary. The store,
 * the mappers, the backup validator and the persisted-data migration all call
 * these, so `monthly_focus` and `goal_monthly_focus` can never drift into two
 * slightly different sets of rules.
 */
import { MAX_FOCUS_ITEMS, type FocusItem } from "@/lib/types";

/**
 * What a cell actually stores: trimmed, blanks dropped, capped. A dropped
 * blank takes its flag with it, since the two are one object — the reason the
 * domain holds `FocusItem[]` rather than two parallel arrays the way the row
 * does.
 */
export function cleanFocusItems(items: FocusItem[]): FocusItem[] {
  return items
    .map((i) => ({ text: i.text.trim(), important: i.important === true }))
    .filter((i) => i.text !== "")
    .slice(0, MAX_FOCUS_ITEMS);
}

/** Same text, same marks, same order — the store's "nothing changed" check. */
export function sameFocusItems(a: FocusItem[], b: FocusItem[]): boolean {
  return (
    a.length === b.length &&
    a.every((item, i) => item.text === b[i].text && item.important === b[i].important)
  );
}

/**
 * Row → domain. `important` may be empty (`0019`'s default — "nothing in this
 * cell is marked", which is every row written before the column existed) or
 * one flag per item. Anything else can't come out of the database, since
 * `_important_aligned` refuses it, so a missing flag simply reads as `false`.
 */
export function focusItemsFromRow(items: string[], important: boolean[] | null | undefined): FocusItem[] {
  return items.map((text, i) => ({ text, important: important?.[i] === true }));
}

/**
 * Domain → row. Always writes one flag per item, never the empty shorthand:
 * the two arrays go up together in one upsert, so this is what keeps a
 * reorder or a delete from ever leaving a flag on the wrong action.
 */
export function focusItemsToRow(items: FocusItem[]): { items: string[]; important: boolean[] } {
  return { items: items.map((i) => i.text), important: items.map((i) => i.important) };
}

/**
 * Persisted data and backup files from before importance existed (store
 * version ≤ 11) hold plain strings. Each one becomes an unmarked action — the
 * only reading a list written before the mark existed can have. Anything that
 * is already a `FocusItem` passes through, so running this twice is harmless.
 */
export function upgradeFocusItems(items: unknown): FocusItem[] {
  if (!Array.isArray(items)) return [];
  return items.map((item) =>
    typeof item === "string"
      ? { text: item, important: false }
      : {
          text: String((item as Partial<FocusItem>)?.text ?? ""),
          important: (item as Partial<FocusItem>)?.important === true,
        },
  );
}
