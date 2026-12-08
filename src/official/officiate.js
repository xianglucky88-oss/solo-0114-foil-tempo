import { lockLights } from './lights.js';
export function officiate(contacts, priority, exits, locked = null) {
  if (exits.some(Boolean)) {
    return { halt: true, winner: exits[0] === exits[1] ? null : exits[0] ? 1 : 0,
      reason: exits[0] === exits[1] ? '双方出底线' : '后退出底线', lights: [null, null] };
  }
  const lights = locked ?? lockLights(contacts);
  const count = lights.filter(Boolean).length;
  if (!count) return { halt: false, winner: null, reason: '继续交锋', lights };
  const favored = count === 1 ? lights.findIndex(Boolean) : priority;
  const winner = favored !== null && lights[favored]?.valid ? favored : null;
  return { halt: true, winner, lights,
    reason: favored === null ? '双灯同时无优先' : winner === null ? '无效面停表' : count === 1 ? '单灯有效' : '双灯剑权' };
}
