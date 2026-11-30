/**
 * Categories for a training's additional materials (the optional extras outside the journey).
 * The admin picks one per material when attaching it; learners see the extras grouped by them.
 */
export const EXTRA_CATEGORIES = ['Reference guides', 'Job aids', 'Videos', 'Further reading', 'Templates & forms'] as const

/** A sensible category when none was picked, based on the material type. */
export const defaultExtraCategory = (type: string) => (type === 'VIDEO' ? 'Videos' : type === 'LINK' ? 'Further reading' : 'Reference guides')

/** Groups items by category, in the order of EXTRA_CATEGORIES (anything else last). */
export function groupByExtraCategory<T>(items: T[], categoryOf: (item: T) => string) {
  const order = (c: string) => {
    const i = (EXTRA_CATEGORIES as readonly string[]).indexOf(c)
    return i === -1 ? EXTRA_CATEGORIES.length : i
  }
  const groups = new Map<string, T[]>()
  for (const item of items) {
    const c = categoryOf(item)
    groups.set(c, [...(groups.get(c) ?? []), item])
  }
  return [...groups.entries()].sort((a, b) => order(a[0]) - order(b[0])).map(([category, list]) => ({ category, items: list }))
}
