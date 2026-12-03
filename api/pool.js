// GET -> the pool right now: this window, the last finished one, miners, network rate, leaders and the last 60 windows.
// Each instance rebuilds the numbers at most every 3 s (and always at a window boundary); timing fields are fresh.
const L = require('./_lib');
let memo = null;
module.exports = async (req, res) => {
  try {
    const t0 = Date.now();
    if (!memo || t0 - memo.t > 3000 || L.winOf(t0) !== memo.win) {
      const [ws, recent] = await Promise.all([L.windows(60), L.recent(20)]), cur = ws[0], prev = ws[1];
      const sum = o => Object.values(o || {}).reduce((a, b) => a + b, 0);
      const life = {}; ws.forEach(w => Object.entries(w.work).forEach(([k, v]) => { life[k] = (life[k] || 0) + v; }));
      const total = sum(life);
      const leaders = Object.entries(life).sort((a, b) => b[1] - a[1]).slice(0, 20).map(([w, v]) => ({ wallet: w, work: v, share: total ? v / total : 0 }));
      const lastWindows = ws.slice(1, 61).map(w => ({ window: w.window, miners: Object.keys(w.work).length, work: sum(w.work), proofs: sum(w.proofs) }));
      memo = { t: t0, win: L.winOf(t0), data: {
        launched: L.CFG.launched, store: L.store, minBits: L.CFG.minBits,
        window: { n: cur.window, miners: Object.keys(cur.work).length, work: sum(cur.work), proofs: sum(cur.proofs) },
        rate: prev ? sum(prev.work) / 60 : 0, miners: prev ? Object.keys(prev.work).length : 0, proofsPerMin: prev ? sum(prev.proofs) : 0,
        leaders, lastWindows, recent,
      } };
    }
    const now = Date.now(), d = memo.data;
    L.send(res, 200, { ...d, window: { ...d.window, endsIn: L.CFG.windowMs - (now % L.CFG.windowMs) }, at: now }, 'no-store');
  } catch (e) { L.send(res, 502, { error: String(e.message || e) }); }
};
