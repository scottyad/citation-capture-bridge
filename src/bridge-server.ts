import { createServer, IncomingMessage, ServerResponse, Server } from 'http';
import type { CitationData } from './types';

const MAX_BODY_BYTES = 8 * 1024 * 1024;
const DEFAULT_PORT = 27300;
const PORT_ATTEMPTS = 10;

export interface CaptureResult {
  file: string;
  opened: boolean;
}

export interface BridgeServerOptions {
  /** Preferred port; the server walks upward if it is taken. */
  port?: number;
  /** Vault name, reported by /ping so the extension can confirm the target. */
  getVaultName: () => string;
  /** Performs the actual write (+ optional open) inside Obsidian. */
  onCapture: (data: CitationData, folderPath?: string) => Promise<CaptureResult>;
}

/**
 * Loopback HTTP bridge between the browser extension and Obsidian.
 *
 * The extension cannot call registerObsidianProtocolHandler without the OS
 * showing an external-protocol dialog, and that dialog is gated per-origin by
 * the browser. A loopback listener removes the dialog entirely: the extension
 * POSTs JSON straight to 127.0.0.1 and Obsidian answers with the saved file.
 */
export class BridgeServer {
  private server: Server | null = null;
  private activePort = 0;
  private readonly options: BridgeServerOptions;
  private preferredPort: number;

  constructor(options: BridgeServerOptions) {
    this.options = options;
    this.preferredPort = options.port ?? DEFAULT_PORT;
  }

  get port(): number {
    return this.activePort;
  }

  get running(): boolean {
    return this.server !== null;
  }

  setPreferredPort(port: number): void {
    this.preferredPort = port;
  }

  /** Binds to loopback only. Returns the port actually used, or null on failure. */
  async start(): Promise<number | null> {
    if (this.server) {
      return this.activePort;
    }

    for (let offset = 0; offset < PORT_ATTEMPTS; offset++) {
      const port = this.preferredPort + offset;
      const bound = await this.tryBind(port);
      if (bound) {
        this.activePort = port;
        return port;
      }
    }
    return null;
  }

  private tryBind(port: number): Promise<boolean> {
    return new Promise((resolve) => {
      const server = createServer((req, res) => {
        this.handle(req, res).catch((err) => {
          this.send(res, 500, { ok: false, error: String(err?.message || err) });
        });
      });

      // Never accept connections from other machines.
      server.on('error', () => resolve(false));
      server.listen(port, '127.0.0.1', () => {
        server.removeAllListeners('error');
        server.on('error', () => {});
        this.server = server;
        resolve(true);
      });
    });
  }

  stop(): void {
    if (this.server) {
      try {
        this.server.close();
      } catch {
        // ignore
      }
      this.server = null;
      this.activePort = 0;
    }
  }

  private isAllowedOrigin(req: IncomingMessage): boolean {
    const origin = req.headers.origin;
    // Requests without an Origin come from non-browser local clients; browsers
    // always attach it for cross-origin POSTs, and a web page cannot forge it.
    if (!origin) return true;
    return origin.startsWith('chrome-extension://') || origin.startsWith('moz-extension://');
  }

  private applyCors(req: IncomingMessage, res: ServerResponse): void {
    const origin = req.headers.origin;
    if (origin && this.isAllowedOrigin(req)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.setHeader('Access-Control-Allow-Private-Network', 'true');
    res.setHeader('Access-Control-Max-Age', '86400');
  }

  private send(res: ServerResponse, status: number, body: unknown): void {
    const payload = JSON.stringify(body);
    res.writeHead(status, {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(payload),
      'Cache-Control': 'no-store'
    });
    res.end(payload);
  }

  private readBody(req: IncomingMessage): Promise<string> {
    return new Promise((resolve, reject) => {
      let size = 0;
      const chunks: Buffer[] = [];
      req.on('data', (chunk: Buffer) => {
        size += chunk.length;
        if (size > MAX_BODY_BYTES) {
          reject(new Error('Request body too large.'));
          req.destroy();
          return;
        }
        chunks.push(chunk);
      });
      req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      req.on('error', reject);
    });
  }

  private async handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    this.applyCors(req, res);

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    if (!this.isAllowedOrigin(req)) {
      this.send(res, 403, { ok: false, error: 'Origin not permitted.' });
      return;
    }

    const url = req.url || '/';

    if (req.method === 'GET' && url.startsWith('/ping')) {
      this.send(res, 200, {
        ok: true,
        app: 'citation-capture-bridge',
        protocol: 1,
        vault: this.options.getVaultName()
      });
      return;
    }

    if (req.method === 'POST' && url.startsWith('/capture')) {
      let parsed: any;
      try {
        parsed = JSON.parse(await this.readBody(req));
      } catch (err: any) {
        this.send(res, 400, { ok: false, error: `Invalid JSON: ${err?.message || err}` });
        return;
      }

      const data = parsed?.data;
      if (!data || typeof data !== 'object' || !data.citekey) {
        this.send(res, 400, { ok: false, error: 'Payload must include data.citekey.' });
        return;
      }

      try {
        const result = await this.options.onCapture(data as CitationData, parsed?.folderPath);
        this.send(res, 200, { ok: true, file: result.file, opened: result.opened });
      } catch (err: any) {
        this.send(res, 500, { ok: false, error: String(err?.message || err) });
      }
      return;
    }

    this.send(res, 404, { ok: false, error: `Unknown route: ${req.method} ${url}` });
  }
}
