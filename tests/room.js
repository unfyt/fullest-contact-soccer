// A pretend connection for testing online play, with lag and lost messages. Stands in for the room inside a
// Claude artifact (see throughClaude in net/transport.js).
import assert from 'node:assert/strict';

const MESSAGE_LIMIT = 4096; // bytes
let people = 0;

// latency: ms, one way. loss: the share of messages that never arrive
export function pretendRooms({ latency, loss }) {
  const rooms = new Map(); // who's in each one, by its name

  function joinRoom(name) {
    const me = { id: 'p' + people, presence: {}, listeners: [] };
    people++;
    if (!rooms.has(name)) {
      rooms.set(name, []);
    }
    const members = rooms.get(name);
    members.push(me);

    function tellOthers(change) {
      for (const member of members.filter((other) => other !== me)) {
        member.listeners.forEach((listener) => listener({ joined: [], left: [], updated: [], ...change }));
      }
    }
    return {
      peers: () => members.map(({ id, presence }) => ({ peer: id, sameTab: id === me.id, presence })),
      connected: () => true,
      onPeers: (listener) => me.listeners.push(listener),
      leave: async () => {
        members.splice(members.indexOf(me), 1);
        tellOthers({ left: [{ peer: me.id }] });
      },
      presence: async (data) => {
        const text = JSON.stringify(data);
        assert(text.length <= MESSAGE_LIMIT, `a message is ${text.length} bytes, over ${MESSAGE_LIMIT}`);
        me.presence = JSON.parse(text);
        if (Math.random() >= loss) {
          const deliver = () =>
            tellOthers({ updated: [{ peer: me.id, sameTab: false, presence: JSON.parse(text) }] });
          setTimeout(deliver, latency + Math.random() * 25);
        }
      },
    };
  }
  // Rapier reads the clock from window.performance, so it has to be here
  globalThis.window = {
    performance,
    claude: { use: async () => ({ join: async (name) => joinRoom(name) }) },
  };
}
