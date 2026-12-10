/**
 * Canonical project categories. Admins can still enter a custom name, but these
 * are the preferred labels and the order used by public filters.
 */
export const PROJECT_CATEGORIES = [
  'AI & Data',
  'AI Tooling',
  'Full-Stack / Desktop Apps',
  'Infrastructure',
  'Experiments',
] as const;

export type ProjectCategory = (typeof PROJECT_CATEGORIES)[number];

export const DEFAULT_PROJECT_CATEGORY: ProjectCategory = PROJECT_CATEGORIES[2];

export function isProjectCategory(value: string): value is ProjectCategory {
  return (PROJECT_CATEGORIES as readonly string[]).includes(value);
}

/** Preset categories first, then custom names alphabetically. */
export function sortProjectCategories(values: Iterable<string>): string[] {
  const unique = Array.from(new Set(Array.from(values).map((value) => value.trim()).filter(Boolean)));
  const order = new Map<string, number>(
    PROJECT_CATEGORIES.map((category, index) => [category, index])
  );

  return unique.sort((a, b) => {
    const aIndex = order.get(a);
    const bIndex = order.get(b);
    if (aIndex !== undefined || bIndex !== undefined) {
      return (aIndex ?? Number.POSITIVE_INFINITY) - (bIndex ?? Number.POSITIVE_INFINITY);
    }
    return a.localeCompare(b);
  });
}
