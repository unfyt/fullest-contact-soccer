// Bots. They only choose an input, the same {x, z, kick, to, pow, fire} a person sends, and everything else follows from the rules.
// Only the host runs this, so Math.random() is fine here. Anything a bot remembers between ticks is lost if the host changes.
import { BARGE, RODEO, JOG, KICK, LEVITATE, PITCH, STEP, clamp, wrap } from './rules.js';
import { ITEMS } from './items.js';
import { PRANK } from './crowd.js';

export function createBots(sim, { at, attack, mateOf, flat, angTo, pass, emit, star, canParty, fresh, peelNear, fanNear, full }) {
  const { players, ball, tune } = sim, { w, l } = PITCH;

  function think(p) {
    const me = at(p), b = ball.translation(), bv = ball.linvel(), a = attack(p.team), own = sim.owner, skill = tune.bots, mate = mateOf(p);
    const inp = p.input = { x: 0, z: 0, kick: false, fire: false, dodge: false };
    p.force = null;
    if (tune.freeze) { p.tell = 0; return; }           // a setting, for trying things out on them
    if (sim.practice) { p.tell = 0; sim.script?.(p, inp); return; }      // they only do what a lesson tells them to
    if (p.recv && (p.recv.t -= STEP) <= 0) p.recv = null;
    if (p.state === 'aim') { inp.fire = p.aim.t < p.aimFor; return; }
    if (p.state === 'held') { inp.kick = Math.random() < 0.12 * skill; return; }      // wriggle
    if (p.act?.kind === 'levitate') { if (p.act.t < LEVITATE.hold - 0.6 && Math.random() < 0.05) { inp.dodge = true; inp.way = Math.atan2(-b.x, a * l / 2 - b.z); } return; }      // flick it at the goal
    if (['rodeo', 'hat'].includes(p.act?.kind)) {      // toward the goal, and let go when it's close, or before time runs out
      const gz = a * l / 2, d = Math.hypot(me.x, gz - me.z); inp.x = -me.x / d * JOG; inp.z = (gz - me.z) / d * JOG; if (p.act.t < (d < 14 ? RODEO.hold - 0.3 : 0.45) && Math.random() < 0.06) { inp.dodge = true; inp.way = Math.atan2(-me.x, gz - me.z); } return;
    }
    if (p.act?.kind === 'carry' && !p.act.hits.size) { const gz = a * l / 2, d = Math.hypot(me.x, gz - me.z); inp.x = -me.x / d * JOG; inp.z = (gz - me.z) / d * JOG; inp.fire = d < 15 && Math.abs(wrap(p.face - Math.atan2(inp.x, inp.z))) < 0.2 && Math.random() < 0.04; return; }      // the ball: at the goal
    if (p.act?.kind === 'carry') {                     // at their teammate if they're close, otherwise at the nearest goal
      const u = players.find(q => q.team !== p.team && !['down', 'held'].includes(q.state) && flat(at(q), me) < 9), x = u ? at(u).x : 0, z = u ? at(u).z : Math.sign(me.z || 1) * l / 2, d = Math.hypot(x - me.x, z - me.z) || 1; inp.x = (x - me.x) / d * JOG; inp.z = (z - me.z) / d * JOG; inp.fire = p.act.t < 1.4 && Math.abs(wrap(p.face - Math.atan2(inp.x, inp.z))) < 0.2 && Math.random() < 0.03; return;      // not on a timer, so mashing really can beat them to it
    }
    if (p.state !== 'up') return;
    const to = (x, z, run = false, stop = 0.4) => { const dx = x - me.x, dz = z - me.z, d = Math.hypot(dx, dz), m = run && !p.spent && (p.wind > 0.3 || p.sprint > 0) ? 1 : JOG; if (d > stop) { inp.x = dx / d * m; inp.z = dz / d * m; } };
    if (canParty(p)) { const s = star(), q = at(s); p.tell = 0; if (s !== p) to(q.x, q.z, true, 1.6); return; }      // go and join in
    const distTo = v => flat(at(v), me);
    const foes = players.filter(v => v.team !== p.team && v.state !== 'down').sort((u, v) => distTo(u) - distTo(v)), f = foes[0];

    // See it coming, sometimes: slip sideways out of a tackle or a punch
    const trouble = foes.find(v => v.act && ['dive', 'lariat', 'punch', 'barge', 'smack'].includes(v.act.kind) && distTo(v) < (v.act.kind === 'punch' ? 2.5 : 5) && Math.abs(wrap(angTo(v, p) - v.face)) < 0.5);
    if (trouble && p.item === 'luchador' && own !== p && p.cdFire <= 0 && Math.random() < 0.06 * skill) { p.force = 'still'; inp.fire = true; return; }
    if (trouble && p.cdDodge <= 0 && Math.random() < (trouble.act.kind === 'dive' ? 0.013 : 0.035) * skill) { const a2 = trouble.face + (Math.random() < 0.5 ? 1.4 : -1.4); inp.x = Math.sin(a2); inp.z = Math.cos(a2); if (fresh(p)) { inp.way = wrap(a2); inp.dodge = true; } return; }

    // Bots show their hand before they swing
    if (p.tell > 0 && !p.plan) p.tell = 0;
    const it = !p.item && !p.roll && sim.items.find(i => i.t > 0.5 && flat(i, me) < 9);
    if (p.tell > 0) {
      const { v, g } = p.plan, q = at(v); p.tell -= STEP;
      if (g === 'sprint') to(q.x, q.z, true, 0); else { inp.x = clamp((q.x - me.x) * 0.2, -0.4, 0.4); inp.z = clamp((q.z - me.z) * 0.2, -0.4, 0.4); }
      if (p.tell <= 0) { p.face = angTo(p, v, g === 'sprint' ? 0.05 : 0); inp.fire = true; p.force = g; p.aimFor = 0.7 + Math.random() * 1.1; }
      return;
    }
    const pest = own !== p && p.cdFire <= 0 && fanNear(p);      // one of the other coach's fans, in the way
    if (pest && (!p.item || p.sprint > 0.5) && Math.random() < 0.05 * skill) { p.face = Math.atan2(pest.x - me.x, pest.z - me.z); inp.fire = true; p.force = p.item ? 'sprint' : 'jog'; return; }
    if (p.item === 'coach' && own !== p && p.cdFire <= 0 && !full(p) && (!f || distTo(f) > 4.5) && (own?.team === p.team || flat(b, me) > (sim.fans.some(v => v.team === p.team) ? 10 : 6)) && Math.random() < 0.03 * skill) { inp.fire = true; p.force = 'still'; return; }
    if (sim.lob && flat(sim.lob, me) < 2.2) { const d = flat(sim.lob, me) || 1; inp.x = (me.x - sim.lob.x) / d * JOG; inp.z = (me.z - sim.lob.z) / d * JOG; if (skill && Math.random() < 0.8) return; }      // out from under it
    if (p.comboT > 0 && !p.item && f && !f.inv && distTo(f) < 3.2) {      // landed one: keep swinging, if they're quick enough
      const q = at(f); to(q.x, q.z, false, 0.2); p.force = 'jog'; inp.fire = p.cdFire <= 0 && Math.random() < 0.16 * skill; return;
    }
    const wind = (v, g) => { p.tell = 0.3 / (0.6 + 0.4 * skill); p.plan = { v, g }; emit('tell', me, { by: p.id }); };
    const tryHit = (v, wait) => {
      const d = distTo(v), dive = p.sprint > 0.6 && d < 4 && d > 2 && Math.abs(wrap(angTo(p, v) - p.face)) < 0.5;
      if (v.inv > 0 || p.cdFire > 0 || p.slow > 0 || (!dive && d > 2.6)) { p.think = Math.min(p.think, wait * (0.5 + Math.random()) / skill); return; }
      if ((p.think -= STEP) <= 0) { p.think = wait; wind(v, dive ? 'sprint' : 'jog'); }
    };

    if (own === p) {
      const gz = a * l / 2, d = Math.hypot(me.x, gz - me.z), ahead = (at(mate).z - me.z) * a, near = f ? distTo(f) : 99, open = !f || near > 3.5 || (at(f).z - me.z) * a < 0;
      if (p.charge > 0) { inp.kick = p.charge < p.aimFor && near > 2.2; inp.pow = 1; inp.to = wrap(p.face); to(0, gz); return; }      // charging a cannon, or letting go early if someone's coming
      if (p.call > 0 && mate.state !== 'down') { p.call = 0; pass(p); return; }
      // Their one move with the ball: when someone's close, and for the characters, now and then on the way to goal
      if (p.cdFire <= 0) {
        if (!p.item) inp.fire = !!f && !open && near < 3.6 && p.wind > BARGE.cost && !p.spent && Math.abs(wrap(angTo(p, f) - p.face)) < 0.7 && Math.random() < 0.04 * skill;
        else if (p.item === 'coach') inp.fire = near < 4.5 && d > 12 && Math.random() < 0.03 * skill;      // only when he's about to lose it anyway
        else inp.fire = Math.random() < (near < 4.5 ? 0.03 : d < 16 ? 0.012 : 0) * skill;
      }
      to(clamp(me.x, -2, 2), gz, open);
      if (!open) {
        if (mate.state === 'up' && distTo(mate) > 4 && distTo(mate) < 17 && ahead > -6 && Math.random() < 0.03) { pass(p); return; }
        if (Math.random() < 0.02) p.side *= -1;
        inp.x += (me.x > w / 2 - 3 ? -1 : me.x < 3 - w / 2 ? 1 : p.side) * 0.7; const m = Math.hypot(inp.x, inp.z) / JOG; if (m > 1) { inp.x /= m; inp.z /= m; }
      }
      if (d < 12 && Math.abs(wrap(p.face - Math.atan2(-me.x, gz - me.z))) < 0.9 && Math.random() < 0.05) { inp.kick = true; inp.pow = 1; inp.to = wrap(p.face); p.aimFor = near > 4.5 && Math.random() < 0.5 ? KICK.full : 0; }
      return;
    }
    if (p.recv) { if (flat(b, me) < 6) to(b.x + bv.x * 0.25, b.z + bv.z * 0.25, false, 0.1); else to(p.recv.x, p.recv.z, true); return; }
    if (own && own.team !== p.team) {                  // one bot presses, the other holds the goal side
      const q = at(own), v = own.body.linvel(), d = distTo(own);
      if (mate.state === 'down' || d <= flat(q, at(mate))) { if (own.act?.kind === 'rodeo' && !(p.tell > 0)) { if (d < 3.4) to(me.x * 2 - q.x, me.z * 2 - q.z); else if (d > 4.6) to(q.x, q.z, true); if (d < 5.5 && p.cdFire <= 0 && Math.random() < 0.03 * skill) wind(own, 'sprint'); } else { to(q.x + v.x * 0.2, q.z + v.z * 0.2, d > 3 || own.sprint > 0.3, 0.2); tryHit(own, 0.4); } }      // wait at the edge of a rodeo, then dive under it
      else if (it) to(it.x, it.z, true, 0.1);
      else { to(q.x * 0.5, (q.z - a * l / 2) / 2, d > 9); if (d < 1.9) tryHit(own, 0.6); }
      if (ITEMS[p.item]?.far && !(p.tell > 0) && p.cdFire <= 0 && d > 4 && d < 16 && Math.random() < 0.012 * skill) wind(own, (p.item === 'magician' ? d < LEVITATE.reach - 1 && Math.random() < 0.6 : d > 7) ? 'still' : 'jog');
      return;
    }
    if (own) {                                         // a teammate has it: run ahead, or clear the road
      const o = at(own), c = foes.slice().sort((u, v) => flat(at(u), o) - flat(at(v), o))[0];
      if (c && distTo(c) < 4 && p.cdFire <= 0) { const q = at(c); to(q.x, q.z, distTo(c) > 2.5, 0.2); tryHit(c, 0.5); }
      else if (it) to(it.x, it.z, true, 0.1);
      else to(o.x > 0 ? -5 : 5, clamp(o.z + a * 6, -13, 13), Math.abs(o.z + a * 6 - me.z) > 4);
      return;
    }
    const dMe = flat(b, me), dMate = flat(b, at(mate));
    if (p.item === 'magician' && !(p.tell > 0) && p.cdFire <= 0 && dMe > 2.5 && dMe < LEVITATE.reach - 1 && Math.random() < 0.012 * skill) { inp.fire = true; p.force = 'still'; return; }
    if (mate.state === 'down' || dMe <= dMate + 0.3) to(b.x + bv.x * 0.2, b.z + bv.z * 0.2, dMe > 5, 0.1);
    else if (it) to(it.x, it.z, true, 0.1);
    else to(b.x * 0.5, clamp((b.z - a * l / 2) / 2, -14, 14));
    if (f && dMe < 3) tryHit(f, 1.2);
  }

  // One of the two bots on a team watches where it's going: round the banana peel, or through it with a fist. The other one doesn't
  function watchStep(p) {
    const P = sim.prank, inp = p.input, m = Math.hypot(inp.x, inp.z); if (!P || P.kind > 1 || P.t < PRANK.fly || p.state !== 'up' || m < 0.3 || (P.sz * 10 + p.id & 1)) return;
    if (P.kind === 0 && sim.owner !== p && p.cdFire <= 0 && peelNear(p) && Math.random() < 0.1) { inp.fire = true; p.force = 'jog'; return; }
    const me = at(p), dx = P.x - me.x, dz = P.z - me.z, ux = inp.x / m, uz = inp.z / m, ahead = dx * ux + dz * uz, off = dx * uz - dz * ux, wide = PRANK.reach[P.kind] + 0.6; if (ahead < 0 || ahead > 4 || Math.abs(off) > wide) return;
    const s = off > 0 ? -1 : 1, x = ux + uz * s, z = uz - ux * s, k = m / Math.hypot(x, z); inp.x = x * k; inp.z = z * k;
  }
  return p => { think(p); if (!tune.freeze && !sim.practice) watchStep(p); };
}
