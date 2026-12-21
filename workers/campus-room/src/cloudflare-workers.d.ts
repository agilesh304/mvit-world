/**
 * The few Workers runtime APIs the campus room uses, declared here so the root `npx tsc --noEmit` checks the room alongside the game (the
 * full `@cloudflare/workers-types` would clash with the DOM types the game needs). Wrangler bundles against the real runtime.
 */
declare module 'cloudflare:workers' {
  export interface SqlCursor<T> {
    toArray(): T[];
  }
  export interface SqlStorage {
    exec<T = Record<string, unknown>>(query: string, ...bindings: unknown[]): SqlCursor<T>;
  }
  /** A WebSocket the Durable Object accepted for hibernation: it carries a small attachment across hibernation */
  export type HibernatingSocket = WebSocket & {
    serializeAttachment(value: unknown): void;
    deserializeAttachment(): unknown;
  };
  export interface DurableObjectState {
    storage: { sql: SqlStorage };
    acceptWebSocket(ws: WebSocket, tags?: string[]): void;
    getWebSockets(tag?: string): HibernatingSocket[];
    setWebSocketAutoResponse(pair?: unknown): void;
    getWebSocketAutoResponseTimestamp(ws: WebSocket): Date | null;
  }
  export abstract class DurableObject<Env = unknown> {
    protected ctx: DurableObjectState;
    protected env: Env;
    constructor(ctx: DurableObjectState, env: Env);
  }
}
