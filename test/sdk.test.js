const test = require("node:test");
const assert = require("node:assert/strict");
const { ReinvyClient, ReinvyError } = require("..");
test("client scopes requests and decodes fragmented SSE", async (t) => {
  const client = new ReinvyClient({
    baseUrl: "http://core/",
    serviceKey: "service",
  });
  t.mock.method(global, "fetch", async (url, init) => {
    assert.equal(init.headers["X-Service-Key"], "service");
    if (url.endsWith("/stream"))
      return new Response(
        'event: delta\ndata: {"text":"hai"}\n\nevent: done\ndata: {"reply":"hai"}\n\n',
      );
    assert.equal(url, "http://core/api/v1/usage/7?source=telegram&room=dm");
    return Response.json(
      { error: { code: "AUTH", message: "Denied" } },
      { status: 401 },
    );
  });
  await assert.rejects(
    client.getUsage({ user_id: "7", source: "telegram", room: "dm" }),
    (e) => e instanceof ReinvyError && e.status === 401,
  );
  const result = [];
  for await (const event of client.stream({ user_id: "7", message: "hi" }))
    result.push(event.type);
  assert.deepEqual(result, ["delta", "done"]);
});
test("text chunks preserve Unicode and reset requires confirmation", async () => {
  const { assistant, splitText } = require("..");
  const text = "a".repeat(31) + "🙂" + "\n".repeat(100);
  const parts = splitText(text, 32);
  assert.equal(parts.join(""), text);
  assert.ok(parts.every((p) => p.length <= 32 && p.isWellFormed()));
  let cleared;
  const client = { clearMemory: async (s) => (cleared = s) };
  await assistant(client, {}, "clear", "@work");
  assert.equal(cleared, undefined);
  await assistant(client, {}, "reset", "@work confirm");
  assert.equal(cleared.session, "work");
});
