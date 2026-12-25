export interface Scope {
  user_id: string;
  source?: "api" | "telegram" | "discord";
  room?: string;
  session?: string;
}
export interface Preferences {
  model: string;
  personality: "friendly" | "formal" | "expert" | "concise";
  language: string;
  max_context: number;
}
export type Chat = Scope &
  Partial<Omit<Preferences, "max_context">> & {
    message: string;
    signal?: AbortSignal;
    idempotencyKey?: string;
    temporary?: boolean;
    research?: boolean;
    image?: string;
    options?: { temperature?: number; max_context?: number };
  };
export interface Reply {
  reply: string;
  tokens: { input: number; output: number; total: number };
  model_used: string;
  session_id: string;
  sources: { id: string; title: string; page: number }[];
}
export type Action = Scope & {
  action:
    | "new"
    | "sessions"
    | "models"
    | "add"
    | "list"
    | "search"
    | "remove"
    | "done"
    | "calculate"
    | "export"
    | "web"
    | "faq"
    | "unfaq"
    | "transcribe"
    | "speech";
  kind?: "document" | "fact" | "task" | "reminder";
  title?: string;
  text?: string;
  pdf?: string;
  due?: string;
  zone?: string;
  repeat?: "daily" | "weekly";
  moderator?: boolean;
  audio?: string;
  id?: string;
};
export class ReinvyError extends Error {
  status: number;
  code: string;
}
export class ReinvyClient {
  constructor(options: {
    baseUrl: string;
    serviceKey: string;
    timeout?: number;
  });
  chat(input: Chat): Promise<Reply>;
  stream(
    input: Chat,
  ): AsyncGenerator<
    { type: "delta"; data: { text: string } } | { type: "done"; data: Reply }
  >;
  deliveries(): Promise<
    { id: string; owner: string; content: string; lease: string }[]
  >;
  deliveries(ack: { id: string; lease: string }): Promise<{ count: number }>;
  workspace(input: Action): Promise<unknown>;
  getMemory(input: Scope & { limit?: number }): Promise<{
    messages: { role: string; content: string; created_at: string }[];
    summary: string | null;
    total_messages: number;
    session_id: string;
  }>;
  clearMemory(input: Scope): Promise<{ success: boolean; message: string }>;
  getConfig(input: Scope): Promise<Preferences>;
  setConfig(input: Scope & Partial<Preferences>): Promise<Preferences>;
  getUsage(input: Scope): Promise<{
    period: string;
    total_tokens: number;
    total_requests: number;
    estimated_cost_usd: number;
  }>;
  health(): Promise<{
    status: string;
    database: string;
    redis: string;
    latency_ms: number;
  }>;
}
export function assistant(
  client: ReinvyClient,
  scope: Scope,
  command: string,
  args?: string,
  idempotencyKey?: string,
): Promise<string>;
export const commands: string[];
export function splitText(text: string, max: number): string[];
export function pollReminders(
  client: ReinvyClient,
  send: (owner: string, text: string) => Promise<unknown>,
): () => void;
