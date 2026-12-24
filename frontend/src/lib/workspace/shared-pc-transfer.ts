/**
 * @file shared-pc-transfer.ts
 * @description Moves a guest's data between localStorage and sessionStorage when shared-computer
 * mode is switched. It holds CVs that may exist nowhere else: either everything arrives, or
 * nothing changes.
 */

type Item = { id: string; updatedAt?: unknown; createdAt?: unknown };
type PlainObject = Record<string, unknown>;

/** Preferences without user content; the side in use wins and the other needs no copy. */
const REPLACEABLE_KEYS = ['ai_settings_v1'];

function parse(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

function isPlainObject(value: unknown): value is PlainObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isItemList(value: unknown): value is Item[] {
  return Array.isArray(value) && value.every((v) => isPlainObject(v) && typeof v.id === 'string');
}

function isMapOfLists(value: unknown): value is Record<string, Item[]> {
  return isPlainObject(value) && Object.values(value).every(isItemList);
}

function timeOf(...candidates: unknown[]): number {
  for (const value of candidates) {
    const time = typeof value === 'string' ? Date.parse(value) : NaN;
    if (!Number.isNaN(time)) return time;
  }
  return -Infinity;
}

const itemTime = (item: Item) => timeOf(item.updatedAt, item.createdAt);

/** Whether losing one of the two would lose something the user wrote. */
function sameContent(a: Item, b: Item): boolean {
  const essence = (item: PlainObject) =>
    JSON.stringify(
      'content' in item
        ? [item.title, item.templateId, item.designConfig, item.content, item.deletedAt ?? null]
        : { ...item, updatedAt: undefined }
    );
  return essence(a) === essence(b);
}

/** Of two entries with one id: the one with a change the server never got, else the newest. */
function pickItem(active: Item, other: Item): [winner: Item, loser: Item] {
  const unsent = (item: Item) => Boolean((item as PlainObject).localEdit);
  const otherWins =
    unsent(active) === unsent(other) ? itemTime(other) > itemTime(active) : unsent(other);
  return otherWins ? [other, active] : [active, other];
}

/** Every entry of both lists, once per id; `lost` holds the copies that differ from the used one. */
function mergeLists(active: Item[], other: Item[]): { merged: Item[]; lost: Item[] } {
  const otherById = new Map(other.map((item) => [item.id, item]));
  const activeIds = new Set(active.map((item) => item.id));
  const lost: Item[] = [];
  const winners = active.map((item) => {
    const rival = otherById.get(item.id);
    if (!rival) return item;
    const [winner, loser] = pickItem(item, rival);
    if (!sameContent(winner, loser)) lost.push(loser);
    return winner;
  });
  const merged = [...winners, ...other.filter((item) => !activeIds.has(item.id))];
  // Saved versions carry only a creation date and are listed newest first.
  const areVersions = merged.every((i) => i.updatedAt === undefined && i.createdAt !== undefined);
  if (areVersions) merged.sort((a, b) => itemTime(b) - itemTime(a));
  return { merged, lost };
}

function mergeChats(active: Record<string, Item[]>, other: Record<string, Item[]>) {
  const merged: Record<string, Item[]> = { ...other };
  for (const [docId, messages] of Object.entries(active)) {
    const ids = new Set(messages.map((m) => m.id));
    merged[docId] = [...(other[docId] ?? []).filter((m) => !ids.has(m.id)), ...messages];
  }
  return merged;
}

/** `kept` is a value that lost and could not be merged in. */
function resolveClash(activeRaw: string, otherRaw: string): { value: string; kept?: string } {
  if (activeRaw === otherRaw) return { value: activeRaw };
  const active = parse(activeRaw);
  const other = parse(otherRaw);
  if (isItemList(active) && isItemList(other)) {
    const { merged, lost } = mergeLists(active, other);
    return {
      value: JSON.stringify(merged),
      ...(lost.length > 0 ? { kept: JSON.stringify(lost) } : {}),
    };
  }
  if (isMapOfLists(active) && isMapOfLists(other)) {
    return { value: JSON.stringify(mergeChats(active, other)) };
  }
  const draftTime = (v: unknown) => (isPlainObject(v) ? timeOf(v.draftSavedAt, v.updatedAt) : -Infinity);
  return draftTime(other) > draftTime(active)
    ? { value: otherRaw, kept: activeRaw }
    : { value: activeRaw, kept: otherRaw };
}

/**
 * Copies every key with the prefix from `source` (the side in use) to `target`, then calls
 * `switchMode`, and only then removes the source keys. When a write or the switch fails, the
 * target is put back as it was and the result is false. When both sides hold a key, lists are
 * merged; of values that cannot be merged, and of two different entries with one id, one is used
 * and the other is stored next to it under `<key>#kept`.
 */
export function moveGuestKeys(
  source: Storage,
  target: Storage,
  prefix: string,
  switchMode: () => void
): boolean {
  const keys: string[] = [];
  const written: Array<{ key: string; previous: string | null }> = [];
  const write = (key: string, value: string) => {
    const previous = target.getItem(key);
    if (previous === value) return;
    target.setItem(key, value);
    written.push({ key, previous });
  };
  const keep = (key: string, value: string) => {
    for (let n = 1; ; n++) {
      const name = `${key}#kept${n === 1 ? '' : n}`;
      const taken = target.getItem(name) ?? source.getItem(name);
      if (taken === null || taken === value) {
        write(name, value);
        return;
      }
    }
  };

  try {
    for (let i = 0; i < source.length; i++) {
      const key = source.key(i);
      if (key?.startsWith(prefix)) keys.push(key);
    }
    for (const key of keys) {
      const active = source.getItem(key);
      if (active === null) continue;
      const other = target.getItem(key);
      const { value, kept } = other === null ? { value: active } : resolveClash(active, other);
      if (kept !== undefined && !REPLACEABLE_KEYS.includes(key.slice(prefix.length))) {
        keep(key, kept);
      }
      write(key, value);
    }
    switchMode();
  } catch {
    for (const { key, previous } of written.reverse()) {
      try {
        if (previous === null) target.removeItem(key);
        else target.setItem(key, previous);
      } catch {
        // The previous value is still in the merged one or in its `#kept` copy: leave those.
        break;
      }
    }
    return false;
  }

  for (const key of keys) source.removeItem(key);
  return true;
}
