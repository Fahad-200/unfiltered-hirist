import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { SSEClientTransport } from "@modelcontextprotocol/sdk/client/sse.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const CLIENT_INFO = { name: "unfiltered-hirist", version: "0.1.0" };
const TOOL_TIMEOUT_MS = 9_000;

export type HiristTransportKind = "streamable-http" | "sse";

export type HiristSqlRow = Record<string, unknown>;

export interface HiristSqlResult<T = HiristSqlRow> {
  row_count: number;
  truncated: boolean;
  rows: T[];
}

export interface HiristToolInfo {
  name: string;
  description?: string;
}

let cachedClient: Client | null = null;
let connecting: Promise<Client> | null = null;
let transportKind: HiristTransportKind | null = null;

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`${label} timed out after ${ms}ms`));
    }, ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

function readConfig(): { url: URL; apiKey: string } {
  const rawUrl = process.env.HIRIST_MCP_URL?.trim();
  if (!rawUrl) {
    throw new Error("HIRIST_MCP_URL is not set. Add it to .env.local (see .env.local.example).");
  }
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error(`HIRIST_MCP_URL is not a valid URL: ${rawUrl}`);
  }
  const apiKey = process.env.HIRIST_MCP_API_KEY?.trim() ?? "";
  return { url, apiKey };
}

function buildHeaders(apiKey: string): Record<string, string> {
  const headers: Record<string, string> = {};
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }
  return headers;
}

function errorCode(error: unknown): number | undefined {
  if (!error || typeof error !== "object") return undefined;
  const code = (error as { code?: unknown }).code;
  if (typeof code === "number") return code;
  const cause = (error as { cause?: unknown }).cause;
  if (cause && typeof cause === "object") {
    const causeCode = (cause as { code?: unknown }).code;
    if (typeof causeCode === "number") return causeCode;
  }
  return undefined;
}

function is4xxTransportError(error: unknown): boolean {
  const code = errorCode(error);
  if (code !== undefined && code >= 400 && code < 500) return true;
  const message = error instanceof Error ? error.message : String(error ?? "");
  const causeMessage =
    error instanceof Error && error.cause instanceof Error ? ` ${error.cause.message}` : "";
  return /\b(?:http|status|error)\s*:?\s*4\d\d\b/i.test(`${message}${causeMessage}`);
}

async function connectFresh(): Promise<Client> {
  const { url, apiKey } = readConfig();
  const requestInit: RequestInit = { headers: buildHeaders(apiKey) };

  const httpClient = new Client(CLIENT_INFO);
  try {
    const transport = new StreamableHTTPClientTransport(url, { requestInit });
    await withTimeout(
      httpClient.connect(transport),
      TOOL_TIMEOUT_MS,
      "Hirist Streamable HTTP connect",
    );
    transportKind = "streamable-http";
    return httpClient;
  } catch (error) {
    await httpClient.close().catch(() => {});
    if (!is4xxTransportError(error)) throw error;
  }

  const sseClient = new Client(CLIENT_INFO);
  try {
    const transport = new SSEClientTransport(url, { requestInit });
    await withTimeout(sseClient.connect(transport), TOOL_TIMEOUT_MS, "Hirist SSE connect");
    transportKind = "sse";
    return sseClient;
  } catch (error) {
    await sseClient.close().catch(() => {});
    throw error;
  }
}

async function getClient(): Promise<Client> {
  if (cachedClient) return cachedClient;
  if (!connecting) {
    connecting = connectFresh()
      .then((client) => {
        cachedClient = client;
        return client;
      })
      .finally(() => {
        connecting = null;
      });
  }
  return connecting;
}

async function resetClient(): Promise<void> {
  const client = cachedClient;
  cachedClient = null;
  connecting = null;
  transportKind = null;
  if (client) {
    await client.close().catch(() => {});
  }
}

export async function closeHiristClient(): Promise<void> {
  await resetClient();
}

export function getHiristTransport(): HiristTransportKind | null {
  return transportKind;
}

function extractContentText(result: unknown): string {
  const content = (result as { content?: unknown } | null)?.content;
  if (Array.isArray(content) && content.length > 0) {
    const first = content[0] as { text?: unknown } | null;
    if (first && typeof first.text === "string") return first.text;
    const textBlock = content.find(
      (block): block is { type: "text"; text: string } =>
        !!block &&
        typeof block === "object" &&
        (block as { type?: unknown }).type === "text" &&
        typeof (block as { text?: unknown }).text === "string",
    );
    if (textBlock) return textBlock.text;
  }
  const structured = (result as { structuredContent?: unknown } | null)?.structuredContent;
  if (structured !== undefined) {
    try {
      return JSON.stringify(structured);
    } catch {
      return "";
    }
  }
  return "";
}

function parseToolText(text: string): unknown {
  const trimmed = text.trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed);
  } catch {
    return text;
  }
}

export async function callHiristTool<T = unknown>(
  name: string,
  args: Record<string, unknown> = {},
): Promise<T> {
  const task = (async (): Promise<T> => {
    const client = await getClient();
    let result: unknown;
    try {
      result = await client.callTool({ name, arguments: args }, undefined, {
        timeout: TOOL_TIMEOUT_MS,
      });
    } catch (error) {
      await resetClient();
      throw error;
    }
    const text = extractContentText(result);
    const isError = Boolean((result as { isError?: unknown } | null)?.isError);
    if (isError) {
      throw new Error(`Hirist tool "${name}" failed: ${text || "unknown error"}`);
    }
    return parseToolText(text) as T;
  })();

  return withTimeout(task, TOOL_TIMEOUT_MS, `Hirist tool "${name}"`);
}

export async function listHiristTools(): Promise<HiristToolInfo[]> {
  const task = (async (): Promise<HiristToolInfo[]> => {
    const client = await getClient();
    try {
      const { tools } = await client.listTools(undefined, { timeout: TOOL_TIMEOUT_MS });
      return tools.map((tool) => ({ name: tool.name, description: tool.description }));
    } catch (error) {
      await resetClient();
      throw error;
    }
  })();

  return withTimeout(task, TOOL_TIMEOUT_MS, "Hirist listTools");
}

function assertReadOnlySelect(sql: string): void {
  const cleaned = sql
    .replace(/^\s*(?:--[^\n]*(?:\n|$)|\/\*[\s\S]*?\*\/\s*)*/g, "")
    .trim();
  if (!/^(?:select|with)\b/i.test(cleaned)) {
    throw new Error("runHiristSql only accepts read-only SELECT / WITH queries");
  }
  const withoutTrailingSemicolon = cleaned.replace(/;\s*$/, "");
  if (withoutTrailingSemicolon.includes(";")) {
    throw new Error("runHiristSql accepts a single SQL statement only");
  }
}

export async function runHiristSql<T = HiristSqlRow>(
  sql: string,
): Promise<HiristSqlResult<T>> {
  assertReadOnlySelect(sql);
  const raw = await callHiristTool<unknown>("run_sql", { sql });
  if (!raw || typeof raw !== "object" || !Array.isArray((raw as HiristSqlResult).rows)) {
    const detail =
      typeof raw === "string" ? raw.slice(0, 300) : JSON.stringify(raw)?.slice(0, 300);
    throw new Error(`Unexpected run_sql response shape: ${detail ?? String(raw)}`);
  }
  const parsed = raw as HiristSqlResult<T>;
  return {
    row_count: typeof parsed.row_count === "number" ? parsed.row_count : parsed.rows.length,
    truncated: Boolean(parsed.truncated),
    rows: parsed.rows,
  };
}
