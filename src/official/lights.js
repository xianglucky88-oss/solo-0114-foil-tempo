import { LOCK_TICKS } from '../match/rules.js';
export function lockLights(contacts) {
  const times = contacts.filter(Boolean).map(hit => hit.time);
  const first = times.length ? Math.min(...times) : Infinity;
  return contacts.map(hit => hit && hit.time - first <= LOCK_TICKS ? hit : null);
}
