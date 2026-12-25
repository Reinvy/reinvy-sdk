class ReinvyError extends Error {
  constructor(message, status, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
class ReinvyClient {
  #base;
  #key;
  #timeout;
  constructor({ baseUrl, serviceKey, timeout = 60000 }) {
    if (!baseUrl || !serviceKey)
      throw new Error("baseUrl and serviceKey are required");
    this.#base = baseUrl.replace(/\/$/, "") + "/api/v1/";
    this.#key = serviceKey;
    this.#timeout = timeout;
  }
  async #request(method, path, { body, signal, key, stream } = {}) {
    const timeout = AbortSignal.timeout(this.#timeout);
    const headers = {
      "X-Service-Key": this.#key,
      "Content-Type": "application/json",
    };
    if (key) headers["Idempotency-Key"] = key;
    try {
      const response = await fetch(this.#base + path, {
        method,
        headers,
        redirect: "error",
        body: body && JSON.stringify(body),
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      });
      if (stream && response.ok) return response.body;
      const json = await response.json();
      if (!response.ok)
        throw new ReinvyError(
          json.error?.message || "Core unavailable",
          response.status,
          json.error?.code || "CORE_ERROR",
        );
      return json.data ?? json;
    } catch (error) {
      if (error instanceof ReinvyError) throw error;
      if (signal?.aborted) throw new ReinvyError("Cancelled", 499, "CANCELLED");
      if (timeout.aborted) throw new ReinvyError("Timed out", 504, "TIMEOUT");
      throw new ReinvyError("Core unavailable", 502, "NETWORK_ERROR");
    }
  }
  chat({ signal, idempotencyKey: key, ...body }) {
    return this.#request("POST", "chat", { body, key, signal });
  }
  async *stream({ signal, idempotencyKey: key, ...body }) {
    const response = await this.#request("POST", "chat/stream", {
      body,
      key,
      signal,
      stream: true,
    });
    let buffer = "";
    for await (const chunk of response.pipeThrough(new TextDecoderStream())) {
      buffer += chunk;
      let i;
      while ((i = buffer.indexOf("\n\n")) >= 0) {
        const [event, data] = buffer.slice(0, i).split("\n");
        buffer = buffer.slice(i + 2);
        const type = event.slice(7);
        const payload = JSON.parse(data.slice(6));
        if (type === "error")
          throw new ReinvyError("Stream failed", 502, payload.code);
        yield { type, data: payload };
        if (type === "done") return;
      }
    }
    throw new ReinvyError("Stream interrupted", 502, "INCOMPLETE_STREAM");
  }
  #path(resource, { user_id, source, room, session, limit }) {
    if (!/^[\w-]{1,128}$/.test(user_id || ""))
      throw new ReinvyError("Invalid user", 400, "VALIDATION_ERROR");
    const query = new URLSearchParams();
    for (const [k, v] of Object.entries({ source, room, session, limit }))
      if (v !== undefined) query.set(k, v);
    return resource + "/" + user_id + "?" + query;
  }
  deliveries(ack) {
    return this.#request("POST", "deliveries", { body: { ack } });
  }
  workspace(body) {
    return this.#request("POST", "workspace", { body });
  }
  getMemory(params) {
    return this.#request("GET", this.#path("memory", params));
  }
  clearMemory(params) {
    return this.#request("DELETE", this.#path("memory", params));
  }
  getConfig(params) {
    return this.#request("GET", this.#path("config", params));
  }
  setConfig({ user_id, source, room, session, ...body }) {
    return this.#request(
      "PUT",
      this.#path("config", { user_id, source, room, session }),
      { body },
    );
  }
  getUsage(params) {
    return this.#request("GET", this.#path("usage", params));
  }
  health() {
    return this.#request("GET", "health");
  }
}
module.exports = { ReinvyClient, ReinvyError };
