/** Recently opened records for the signed-in person, newest first. Kept in
 * sessionStorage (this tab only, gone when it closes) and cleared at sign-out,
 * because labels can be participant names on a shared office computer. */
import type { SearchItem } from "./search";

const LIMIT = 8;
const PREFIX = "happy:recent:";

function key(userId: string) {
  return PREFIX + userId;
}

export function readRecent(userId: string): SearchItem[] {
  try {
    const value = JSON.parse(sessionStorage.getItem(key(userId)) ?? "[]");
    return Array.isArray(value) ? value.slice(0, LIMIT) : [];
  } catch {
    return [];
  }
}

export function rememberRecent(userId: string, item: SearchItem) {
  if (!item.id || !item.label) return;
  try {
    const items = readRecent(userId).filter(
      (entry) =>
        !(entry.id === item.id && entry.entity_type === item.entity_type),
    );
    sessionStorage.setItem(
      key(userId),
      JSON.stringify([item, ...items].slice(0, LIMIT)),
    );
  } catch {
    // Storage can be unavailable (private mode); recents are a convenience.
  }
}

export function clearRecent() {
  try {
    for (let index = sessionStorage.length - 1; index >= 0; index -= 1) {
      const name = sessionStorage.key(index);
      if (name?.startsWith(PREFIX)) sessionStorage.removeItem(name);
    }
  } catch {
    // Nothing to clear.
  }
}
