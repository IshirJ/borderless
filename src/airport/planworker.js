// the plan of one airport, away from the game (airports.js)
import { plan } from './plan.js';
self.onmessage = ({ data: { n, data, id } }) => { let pl = null; try { pl = plan(data, id); if (pl) delete pl.net; } catch (e) { console.warn('airport plan', id, e); } self.postMessage({ n, pl }); };
