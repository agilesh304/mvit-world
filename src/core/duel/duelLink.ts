import { createStore, type Store } from '../activities/store';
import { loadPeer } from '../league/squad';
import { peerOptions } from '../net/iceServers';
import { DUEL_TOKEN } from './wire';

/**
 * The two screens of an online Pen Fight, straight to each other (no campus hub in between): the one who invited holds the room's peer id
 * (`mvit-duel-<room>`), the one who accepted connects to it, trying again for a while in case it is not open yet. Only numbers cross it
 * (a flick, where the pens settled): never any text.
 *
 * `status`: connecting, open, or closed (never opened in time, the other left, or this end closed it)
 */
export type LinkStatus = 'connecting' | 'open' | 'closed';
export interface DuelLink {
  status: Store<LinkStatus>;
  send(msg: unknown): void;
  /** every message from the other end */
  onMessage: (msg: unknown) => void;
  close(): void;
}

export const DUEL_PREFIX = 'mvit-duel-';
/** The whole connection may take this long (the broker, then ICE through a TURN relay on mobile data) */
export const LINK_OPEN_MS = 20000;
/** The one who accepted asks for the host's peer id again this often while it is not there yet */
const RETRY_MS = 1500;

type PeerLike = {
  on(ev: string, f: (x?: never) => void): void;
  connect(id: string, o?: object): ConnLike;
  destroy(): void;
  destroyed?: boolean;
};
type ConnLike = { on(ev: string, f: (x?: never) => void): void; send(x: unknown): void; close(): void; open?: boolean; peer?: string };
export interface LinkIO {
  peer(id?: string, options?: object): Promise<PeerLike>;
  after(ms: number, f: () => void): number;
  stop(id: number): void;
}

const liveIO: LinkIO = {
  peer: async (id, options) => {
    const { Peer } = await loadPeer();
    const o = options ?? (await peerOptions());
    return (id ? new Peer(id, o) : new Peer(o)) as unknown as PeerLike;
  },
  after: (ms, f) => window.setTimeout(f, ms),
  stop: (id) => window.clearTimeout(id),
};

export function openDuelLink(room: string, role: 'host' | 'guest', io: LinkIO = liveIO): DuelLink {
  const status = createStore<LinkStatus>('connecting');
  let peer: PeerLike | null = null;
  let conn: ConnLike | null = null;
  let over = false;
  const link: DuelLink = {
    status,
    send: (msg) => {
      if (conn && status.get() === 'open') conn.send(msg);
    },
    onMessage: () => {},
    close: () => {
      if (over) return;
      over = true;
      if (conn && status.get() === 'open') {
        try {
          conn.send({ t: 'bye' });
        } catch {
          /* gone already */
        }
      }
      status.set('closed');
      try {
        peer?.destroy();
      } catch {
        /* gone already */
      }
    },
  };
  if (!DUEL_TOKEN.test(room)) {
    status.set('closed');
    return link;
  }
  const deadline = io.after(LINK_OPEN_MS, () => {
    if (status.get() === 'connecting') link.close();
  });
  const take = (c: ConnLike) => {
    conn = c;
    c.on('open', () => {
      if (over) return;
      io.stop(deadline);
      status.set('open');
    });
    c.on('data', (raw?: never) => {
      if (over) return;
      if ((raw as { t?: unknown } | undefined)?.t === 'bye') return link.close();
      link.onMessage(raw);
    });
    const gone = () => {
      if (conn === c && status.get() === 'open') link.close();
    };
    c.on('close', gone);
    c.on('error', gone);
  };
  void (async () => {
    try {
      peer = await io.peer(role === 'host' ? DUEL_PREFIX + room : undefined);
    } catch {
      return link.close();
    }
    if (over) return peer.destroy();
    const p = peer;
    if (role === 'host') {
      // the first to come in is the rival; anyone else is turned away
      p.on('connection', (c?: never) => {
        const cc = c as unknown as ConnLike;
        if (conn || over) return cc.close();
        take(cc);
      });
      p.on('error', () => {
        if (status.get() === 'connecting') link.close();
      });
      return;
    }
    const knock = () => {
      if (over || status.get() !== 'connecting') return;
      take(p.connect(DUEL_PREFIX + room, { serialization: 'json', reliable: true }));
    };
    p.on('open', knock);
    // the host's id is not there yet: ask again in a moment, until the deadline
    p.on('error', (err?: never) => {
      if ((err as { type?: string } | undefined)?.type === 'peer-unavailable' && status.get() === 'connecting') io.after(RETRY_MS, knock);
      else if (status.get() === 'connecting') link.close();
    });
  })();
  return link;
}
