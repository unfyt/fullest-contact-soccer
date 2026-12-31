// Getting messages between browsers, in one of two ways. Both give back the same thing, so nothing else needs
// to know which it is:
//   id        who you are
//   send(m)   to everyone. It may get lost
//   alive()   still connected, as far as we know
//   leave()
// and both call these:
//   on.data(id, m)   a message from someone
//   on.leave(id)     someone left
//   on.dead()        we were cut off
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const connect = (room, on) => (window.claude?.use ? throughClaude(room, on) : direct(room, on));

// Inside a Claude artifact: messages go through the page's own room. No accounts beyond Claude, no server of
// ours. A message is something each person has up (their presence), and everyone sees it change.
async function throughClaude(name, on) {
  const lobby = await Promise.race([window.claude.use('room'), wait(15000)]);
  if (!lobby) {
    throw Error('no-room');
  }
  const room = await lobby.join(name);
  const myId = () => room.peers().find((peer) => peer.sameTab)?.peer;
  for (let tries = 0; tries < 50 && !myId(); tries++) {
    await wait(100);
  }
  if (!myId()) {
    throw Error('no-room');
  }

  const onChange = ({ joined, updated, left }) => {
    for (const { peer, sameTab, presence } of [...joined, ...updated]) {
      if (!sameTab && presence.d) {
        on.data(peer, presence.d);
      }
    }
    for (const { peer } of left) {
      on.leave(peer);
    }
  };
  room.onPeers(onChange, () => on.dead());
  return {
    id: myId(),
    send: (message) => {
      room.presence({ d: message }).catch(() => {});
    },
    alive: () => room.connected(),
    leave: () => room.leave().catch(() => {}),
  };
}

// Hosted anywhere else: browsers connect straight to each other (WebRTC, introduced by public Nostr relays)
async function direct(name, on) {
  const [{ joinRoom }, config] = await Promise.all([import('../p2p.js'), import('../config.js')]);
  const room = joinRoom({ appId: config.APP_ID, identity: 'none', ...config.P2P }, name);
  const channel = room.makeAction('u');
  channel.onMessage((message, { peerId }) => on.data(peerId, message));
  room.onPeerLeave(({ peerId }) => on.leave(peerId));
  const { peerId } = await room.getSelf();
  addEventListener('pagehide', () => room.leave());
  return {
    id: peerId,
    send: (message) => {
      const anyoneThere = Object.keys(room.getPeers()).length > 0;
      if (anyoneThere) {
        channel.send(message).catch(() => {});
      }
    },
    alive: () => true,
    leave: () => room.leave(),
  };
}
