// WebSocket hub: tracks connected clients (display + control panels),
// broadcasts config / aircraft / status, and applies inbound config commands.

import { WebSocketServer, WebSocket } from "ws";
import type { IncomingHttpHeaders, Server } from "node:http";
import type {
  ClientMessage,
  ServerMessage,
  Config,
  Aircraft,
  GroundAircraft,
  SourceStatus,
} from "@shared/index.js";
import { ConfigValidationError, type ConfigStore } from "./config-store.js";

export interface HubDeps {
  store: ConfigStore;
  getSnapshot: () => { now: number; aircraft: Aircraft[] };
  getStatus: () => SourceStatus;
  /** Latest airport surface snapshot (null until the first successful poll). */
  getGround?: () => { at: number; aircraft: GroundAircraft[] } | null;
  /** Defends against cross-site WebSocket hijack. Receives the upgrade
   *  request's headers. */
  isUpgradeAllowed?: (headers: IncomingHttpHeaders) => boolean;
}

export class Hub {
  private wss: WebSocketServer;
  private clients = new Set<WebSocket>();

  constructor(server: Server, private deps: HubDeps) {
    const allow = deps.isUpgradeAllowed ?? (() => true);
    this.wss = new WebSocketServer({
      server,
      path: "/ws",
      verifyClient: (info, cb) => {
        // info.origin also covers the old protocol's sec-websocket-origin.
        const origin = info.origin || info.req.headers.origin;
        if (allow({ ...info.req.headers, origin })) {
          cb(true);
        } else {
          cb(false, 403, "Forbidden: cross-site or unlisted Origin");
        }
      },
    });
    this.wss.on("connection", (ws) => this.onConnect(ws));

    // Push config changes from any source (REST or another WS client).
    deps.store.subscribe((config) => this.broadcast({ type: "config", config }));
  }

  private onConnect(ws: WebSocket): void {
    this.clients.add(ws);

    // Prime the new client with current state.
    this.send(ws, { type: "config", config: this.deps.store.get() });
    const snap = this.deps.getSnapshot();
    this.send(ws, { type: "aircraft", now: snap.now, aircraft: snap.aircraft });
    this.send(ws, { type: "status", status: this.deps.getStatus() });
    const ground = this.deps.getGround?.();
    if (ground) {
      this.send(ws, { type: "ground", at: ground.at, aircraft: ground.aircraft });
    }

    ws.on("message", (raw) => this.onMessage(ws, raw.toString()));
    ws.on("close", () => this.clients.delete(ws));
    ws.on("error", () => this.clients.delete(ws));
  }

  private onMessage(ws: WebSocket, raw: string): void {
    let msg: ClientMessage;
    try {
      msg = JSON.parse(raw) as ClientMessage;
    } catch {
      return;
    }
    switch (msg.type) {
      case "patchConfig":
        this.writeConfig(ws, () => this.deps.store.patch(msg.patch)); // store.subscribe broadcasts
        break;
      case "setConfig":
        this.writeConfig(ws, () => this.deps.store.set(msg.config));
        break;
      case "resetConfig":
        this.deps.store.reset();
        break;
      case "hello":
        break;
    }
  }

  broadcastAircraft(now: number, aircraft: Aircraft[]): void {
    this.broadcast({ type: "aircraft", now, aircraft });
  }
  broadcastStatus(status: SourceStatus): void {
    this.broadcast({ type: "status", status });
  }
  broadcastGround(at: number, aircraft: GroundAircraft[]): void {
    this.broadcast({ type: "ground", at, aircraft });
  }
  broadcastConfig(config: Config): void {
    this.broadcast({ type: "config", config });
  }

  private writeConfig(ws: WebSocket, write: () => void): void {
    try {
      write();
    } catch (err) {
      if (err instanceof ConfigValidationError) {
        this.send(ws, { type: "config", config: this.deps.store.get() });
        return;
      }
      throw err;
    }
  }

  private broadcast(msg: ServerMessage): void {
    const data = JSON.stringify(msg);
    for (const ws of this.clients) {
      if (ws.readyState === WebSocket.OPEN) ws.send(data);
    }
  }
  private send(ws: WebSocket, msg: ServerMessage): void {
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
  }
}
