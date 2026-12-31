// TASKS - things worth doing between missions. Each has a counter, pays once, and is saved.
const LIST = [
  ['parcels', 'Reliable courier', 'Deliver 3 parcels from the courier depot.', 3, 600, 'depot'], ['fares', 'Meter reader', 'Take 3 taxi fares. Drive any taxi and wait for a call.', 3, 700],
  ['cars', 'Borrower', 'Take 5 different cars from the street.', 5, 500], ['escapes', 'Not today', 'Escape the police twice.', 2, 800], ['bigEscape', 'Roadblock runner', 'Escape a level 3 chase.', 1, 2500],
  ['robberies', 'Till trouble', 'Rob a store and get away with the money.', 2, 1000, 'store'], ['respray', 'Fresh coat', 'Get a car resprayed.', 1, 250, 'respray'], ['guns', 'Well stocked', 'Own 4 weapons.', 4, 900, 'weapons'],
  ['races', 'Port Calder circuit', 'Win 2 street races.', 2, 1500, 'race'], ['finds', 'Beachcomber', 'Pick up 10 items left around the city.', 10, 750], ['districts', 'Know your way', 'Visit 7 districts.', 7, 500], ['speed', 'Coast road', 'Reach 160 km/h.', 160, 600],
];
export function createTasks({ jobs, say, audio, where }) {
  const have = {}, paid = new Set(), seen = new Set();
  jobs.extra('tasks', () => ({ have: { ...have }, paid: [...paid], seen: [...seen] }), (o) => { if (!o) return; for (const k in o.have || {}) if (Number.isFinite(o.have[k])) have[k] = o.have[k]; for (const k of o.paid || []) paid.add(k); for (const s of o.seen || []) seen.add(s); });
  function set(id, n) { if (!(n > (have[id] || 0))) return; have[id] = n; const t = LIST.find((q) => q[0] === id); if (t && n >= t[3] && !paid.has(id)) { paid.add(id); jobs.earn(t[4]); audio?.win?.(); say(`Task done: ${t[1]}. $${t[4]}`, 'good'); jobs.store(); } }
  return { add: (id, n = 1) => set(id, (have[id] || 0) + n), set, visit(name) { if (name && !seen.has(name)) { seen.add(name); set('districts', seen.size); } },
    get list() { return LIST.map(([id, title, note, need, pay, at]) => ({ id, title, note: `${note} ${Math.min(need, Math.floor(have[id] || 0))} of ${need}`, need, pay, have: Math.min(need, have[id] || 0), done: paid.has(id), at: at ? where(at) : null })).sort((a, b) => a.done - b.done); } };
}
