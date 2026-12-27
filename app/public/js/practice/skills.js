/* The skill and level lists: data files on our own site (public/data/skills/), one per program, in two groups
   (Fundamentals and Specialty). Flattened here into one lookup by skill and an ordered list of levels. */

/* Read once and shared: Practice, Home and Find each asked for all fifteen files again (2026-12-26). Nobody changes what
   they get. One that didn't load is asked for again next time. */
let asked = null;
export function loadSkills() {
  asked ||= read().catch((e) => {
    asked = null;
    throw e;
  });
  return asked;
}
async function read(base = "/data/skills/") {
  const index = await (await fetch(base + "index.json")).json();
  const lists = await Promise.all(index.lists.map(async (l) => (await fetch(base + l.file)).json()));
  return buildSkills(lists);
}

export function buildSkills(lists) {
  const skills = new Map(), levels = [];
  let order = 0;
  for (const list of lists) {
    for (const level of list.levels) {
      const key = `${list.id}/${level.id}`;
      const entry = { key, name: level.name, list: list.program, group: list.group, skillIds: [] };
      for (const s of level.skills) {
        if (skills.has(s.id)) continue;
        skills.set(s.id, { id: s.id, name: s.name, cat: s.cat, bonus: !!s.bonus, level: level.name, levelKey: key, list: list.program, group: list.group, order: order++ });
        entry.skillIds.push(s.id);
      }
      levels.push(entry);
    }
  }
  return { skills, levels };
}
