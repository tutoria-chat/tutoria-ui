import type { Page, Route, Request } from '@playwright/test';
import { E2E_HOSTS } from '../../playwright.config';

/**
 * In-browser stand-in for the Tutoria backends.
 *
 * Every request the dashboard sends to the .NET API, the AI API, the files API or the widget
 * host is answered here. Tests register handlers for what they care about; anything else is
 * recorded in `unmocked` and answered 404, so a page that starts calling a new endpoint shows
 * up in the test output instead of silently hitting the network.
 */

export type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface RecordedCall {
  method: string;
  host: 'api' | 'ai' | 'files';
  path: string;
  query: Record<string, string>;
  body: unknown;
}

export interface MockContext {
  params: string[];
  query: Record<string, string>;
  body: any;
  request: Request;
}

export type MockResult =
  | { status?: number; json?: unknown; text?: string; headers?: Record<string, string> }
  | unknown;

type Handler = (ctx: MockContext) => MockResult | Promise<MockResult>;

interface RouteDef {
  method: Method;
  host: 'api' | 'ai' | 'files';
  pattern: RegExp;
  handler: Handler;
}

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
  'access-control-allow-headers': '*',
  'access-control-expose-headers': '*',
};

function toRegExp(path: string): RegExp {
  // "/api/courses/:id/students" -> ^/api/courses/([^/]+)/students/?$
  const source = path
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    .replace(/:[A-Za-z]+/g, '([^/]+)');
  return new RegExp(`^${source}/?$`);
}

function isResponseShape(value: unknown): value is { status?: number; json?: unknown; text?: string; headers?: Record<string, string> } {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const keys = Object.keys(value as object);
  return keys.length > 0 && keys.every((k) => ['status', 'json', 'text', 'headers'].includes(k));
}

export class MockApi {
  readonly calls: RecordedCall[] = [];
  readonly unmocked: RecordedCall[] = [];
  private readonly routes: RouteDef[] = [];

  /** Register a handler. Later registrations win, so a test can override a default. */
  on(method: Method, path: string | RegExp, handler: Handler | object, host: 'api' | 'ai' | 'files' = 'api'): this {
    const fn: Handler = typeof handler === 'function' ? (handler as Handler) : () => handler;
    this.routes.unshift({
      method,
      host,
      pattern: typeof path === 'string' ? toRegExp(path) : path,
      handler: fn,
    });
    return this;
  }

  get(path: string | RegExp, handler: Handler | object) { return this.on('GET', path, handler); }
  post(path: string | RegExp, handler: Handler | object) { return this.on('POST', path, handler); }
  put(path: string | RegExp, handler: Handler | object) { return this.on('PUT', path, handler); }
  patch(path: string | RegExp, handler: Handler | object) { return this.on('PATCH', path, handler); }
  delete(path: string | RegExp, handler: Handler | object) { return this.on('DELETE', path, handler); }

  /** Calls matching a method and path (string with :params, or RegExp). */
  callsTo(method: Method, path: string | RegExp): RecordedCall[] {
    const pattern = typeof path === 'string' ? toRegExp(path) : path;
    return this.calls.filter((c) => c.method === method && pattern.test(c.path));
  }

  async install(page: Page): Promise<void> {
    const hosts: Array<['api' | 'ai' | 'files', string]> = [
      ['api', E2E_HOSTS.api],
      ['ai', E2E_HOSTS.ai],
      ['files', E2E_HOSTS.files],
    ];
    for (const [host, origin] of hosts) {
      await page.route(`${origin}/**`, (route) => this.handle(route, host));
    }
    // The student widget is embedded in an iframe on some pages; it is out of scope here.
    await page.route(`${E2E_HOSTS.widget}/**`, (route) =>
      route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>widget</title><p>widget (e2e stub)</p>' }),
    );
  }

  private async handle(route: Route, host: 'api' | 'ai' | 'files'): Promise<void> {
    const request = route.request();
    const method = request.method();
    if (method === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: CORS });
      return;
    }

    const url = new URL(request.url());
    const query: Record<string, string> = {};
    url.searchParams.forEach((v, k) => { query[k] = v; });

    let body: unknown = null;
    const raw = request.postData();
    if (raw) {
      try { body = JSON.parse(raw); } catch { body = raw; }
    }

    const call: RecordedCall = { method, host, path: url.pathname, query, body };
    this.calls.push(call);

    const def = this.routes.find((r) => r.host === host && r.method === method && r.pattern.test(url.pathname));
    if (!def) {
      this.unmocked.push(call);
      await route.fulfill({
        status: 404,
        headers: CORS,
        contentType: 'application/json',
        body: JSON.stringify({ message: `[e2e] not mocked: ${method} ${host}${url.pathname}` }),
      });
      return;
    }

    const match = def.pattern.exec(url.pathname) ?? [];
    const result = await def.handler({ params: match.slice(1), query, body, request });

    if (isResponseShape(result)) {
      const headers = { ...CORS, ...(result.headers ?? {}) };
      if (result.text !== undefined) {
        await route.fulfill({ status: result.status ?? 200, headers, body: result.text });
      } else {
        await route.fulfill({
          status: result.status ?? 200,
          headers,
          contentType: 'application/json',
          body: JSON.stringify(result.json ?? {}),
        });
      }
      return;
    }

    await route.fulfill({
      status: 200,
      headers: CORS,
      contentType: 'application/json',
      body: JSON.stringify(result ?? {}),
    });
  }

  /** Human-readable list of endpoints that were hit without a handler. */
  describeUnmocked(): string {
    const seen = new Set<string>();
    for (const c of this.unmocked) seen.add(`${c.method} ${c.host}${c.path}`);
    return [...seen].sort().join('\n');
  }
}

/** Reads one text field out of a recorded multipart body (the mock keeps it as raw text). */
export function formField(body: unknown, name: string): string | undefined {
  const match = new RegExp(`name="${name}"\\r\\n\\r\\n([^\\r]*)`).exec(String(body));
  return match?.[1];
}

