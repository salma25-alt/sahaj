export const GROWTH_STEP_IDS = ["mood", "breath", "share", "chat", "listen"];
export const GROWTH_EVENT = "sahaj-growth-updated";

function getLocalDateStr(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function getKeys(alias) {
  const safeAlias = String(alias || "guest").trim() || "guest";
  return {
    dataKey: `sahaj_growth_${safeAlias}`,
    metaKey: `sahaj_growth_meta_${safeAlias}`,
  };
}

function safeReadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function readGrowthState(alias) {
  const today = getLocalDateStr(0);
  const yesterday = getLocalDateStr(-1);
  const { dataKey, metaKey } = getKeys(alias);

  const meta = safeReadJson(metaKey, {
    date: today,
    streak: 0,
    lastCompleteDate: "",
  });

  if (meta.date !== today) {
    const keepStreak =
      meta.lastCompleteDate === yesterday || meta.lastCompleteDate === today;
    const nextMeta = {
      date: today,
      streak: keepStreak ? Number(meta.streak || 0) : 0,
      lastCompleteDate: meta.lastCompleteDate || "",
    };
    try {
      localStorage.setItem(dataKey, JSON.stringify({}));
      localStorage.setItem(metaKey, JSON.stringify(nextMeta));
    } catch {
      // ignore quota errors
    }
    return { done: {}, streak: nextMeta.streak, today };
  }

  const rawDone = safeReadJson(dataKey, {});
  const done =
    rawDone && typeof rawDone === "object" && !Array.isArray(rawDone)
      ? rawDone
      : {};

  return {
    done,
    streak: Number(meta.streak || 0),
    today,
  };
}

export function updateGrowthStep(alias, stepId, value = true) {
  if (!GROWTH_STEP_IDS.includes(stepId)) return readGrowthState(alias);

  const today = getLocalDateStr(0);
  const yesterday = getLocalDateStr(-1);
  const { dataKey, metaKey } = getKeys(alias);

  const current = readGrowthState(alias);
  const nextVal = Boolean(value);
  if (Boolean(current.done[stepId]) === nextVal) {
    return current;
  }

  const nextDone = { ...current.done, [stepId]: nextVal };
  const meta = safeReadJson(metaKey, {
    date: today,
    streak: current.streak,
    lastCompleteDate: "",
  });

  let nextStreak = Number(meta.streak || 0);
  let nextLastComplete = meta.lastCompleteDate || "";

  const allCompleted = GROWTH_STEP_IDS.every((id) => Boolean(nextDone[id]));
  if (allCompleted && nextLastComplete !== today) {
    nextStreak = nextLastComplete === yesterday ? nextStreak + 1 : 1;
    nextLastComplete = today;
  }

  const nextMeta = {
    date: today,
    streak: nextStreak,
    lastCompleteDate: nextLastComplete,
  };

  try {
    localStorage.setItem(dataKey, JSON.stringify(nextDone));
    localStorage.setItem(metaKey, JSON.stringify(nextMeta));
  } catch {
    // ignore quota errors
  }

  try {
    window.dispatchEvent(new Event(GROWTH_EVENT));
  } catch {
    // ignore SSR/test environments
  }

  return { done: nextDone, streak: nextStreak, today };
}
