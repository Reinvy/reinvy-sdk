// Shared text interface. Platform adapters supply trusted identity and delivery.
const help = [
  "/chat pesan · /private pesan · /ask pertanyaan",
  "/new nama · /sessions · /history · /reset confirm",
  "/remember fakta · /note dokumen · /list · /remove id",
  "/task tugas · /done id · /remind 2028-05-10T09:00 Asia/Jakarta pesan",
  "/calc 3*(4+2) · /models · /config · /usage",
  "/web topik · /faq teks (admin) · /unfaq id (admin)",
  "Gunakan @nama di awal pesan untuk memilih sesi, misalnya /chat @kerja Halo.",
].join("\n");
const commands = [
  "help",
  "private",
  "ask",
  "new",
  "sessions",
  "history",
  "remember",
  "note",
  "list",
  "remove",
  "task",
  "done",
  "remind",
  "calc",
  "models",
  "web",
  "faq",
  "unfaq",
  "usage",
];
function splitText(text, max) {
  if (!Number.isInteger(max) || max < 32) throw RangeError("Invalid limit");
  const chunks = [];
  while (text.length > max) {
    let end = text.lastIndexOf("\n", max - 1) + 1;
    if (end < max / 2) end = max;
    if (/[\uD800-\uDBFF]/.test(text[end - 1])) end--;
    chunks.push(text.slice(0, end));
    text = text.slice(end);
  }
  if (text) chunks.push(text);
  return chunks;
}
async function assistant(client, scope, command, args = "", idempotencyKey) {
  args = args.trim();
  const target = args.match(/^@([\w-]{1,48})(?:\s+|$)/);
  if (
    target &&
    ["chat", "history", "private", "ask", "reset", "clear"].includes(command)
  ) {
    scope = { ...scope, session: target[1] };
    args = args.slice(target[0].length);
  }
  const run = (action, params = {}) =>
    client.workspace({ ...scope, action, ...params });
  switch (command) {
    case "help":
      return help;
    case "chat":
    case "ask":
    case "private": {
      if (!args) return "Masukkan pesan.";
      const result = await client.chat({
        ...scope,
        message: args,
        research: command === "ask",
        temporary: command === "private",
        idempotencyKey: command === "private" ? undefined : idempotencyKey,
      });
      return [
        result.reply,
        ...(result.sources || []).map(
          (r, i) => "[" + (i + 1) + "] " + r.title + " · hlm. " + r.page,
        ),
      ].join("\n");
    }
    case "reset":
    case "clear":
      if (args !== "confirm")
        return (
          "Hapus riwayat sesi ini? Ketik /reset " +
          (scope.session ? "@" + scope.session + " " : "") +
          "confirm. Catatan tetap tersimpan."
        );
      await client.clearMemory(scope);
      return "Riwayat sesi dihapus.";
    case "history":
      return (
        (await client.getMemory(scope)).messages
          .map((m) => m.role + ": " + m.content)
          .join("\n") || "Belum ada riwayat."
      );
    case "usage": {
      const u = await client.getUsage(scope);
      return [
        u.period,
        u.total_requests + " permintaan",
        u.total_tokens + " token",
        "Estimasi USD " + u.estimated_cost_usd,
      ].join(" · ");
    }
    case "sessions":
      return (
        (await run("sessions")).map((s) => "@" + s.name).join(", ") ||
        "Belum ada sesi."
      );
    case "new":
      if (!/^[\w-]{1,48}$/.test(args)) return "Gunakan /new nama";
      await run("new", { session: args });
      return "Gunakan /chat @" + args + " pesan";
    case "web":
      return (
        (await run("web", { text: args }))
          .map((i) => i.title + "\n" + i.text + "\n" + i.url)
          .join("\n\n") || "Tidak ditemukan."
      );
    case "faq":
      return "FAQ tersimpan · " + (await run("faq", { text: args })).id;
    case "unfaq":
      return (await run("unfaq", { id: args })).count
        ? "FAQ dihapus."
        : "Tidak ditemukan.";
    case "calc":
      return String((await run("calculate", { text: args })).value);
    case "models":
      return (await run("models")).models.join("\n");
    case "list":
      return (
        (await run("list"))
          .map((i) =>
            [i.kind, i.title, i.state, i.due, i.id].filter(Boolean).join(" · "),
          )
          .join("\n") || "Belum ada entri."
      );
    case "done":
    case "remove":
      return (await run(command, { id: args })).count
        ? "Berhasil."
        : "Entri tidak ditemukan.";
    case "task":
    case "remember":
    case "note":
    case "remind": {
      const kind = {
        task: "task",
        remember: "fact",
        note: "document",
        remind: "reminder",
      }[command];
      const [due, zone, ...rest] = args.split(/\s+/);
      const repeat = ["weekly", "daily"].includes(rest[0])
        ? rest.shift()
        : undefined;
      const item = await run(
        "add",
        kind === "reminder"
          ? { kind, due, zone, repeat, text: rest.join(" ") }
          : { kind, text: args },
      );
      return "Tersimpan · " + item.id + (item.due ? " · " + item.due : "");
    }
    default:
      return help;
  }
}
module.exports = { assistant, commands, splitText };

// The acknowledgement follows delivery. A failed delivery becomes eligible again after the lease expires.
module.exports.pollReminders = function (client, send) {
  let stopped = false;
  async function poll() {
    try {
      const items = await client.deliveries();
      for (const { id, owner, content, lease } of items) {
        try {
          await send(owner, "⏰ " + content);
          await client.deliveries({ id, lease });
        } catch {
          console.warn("Reminder delivery pending", id);
        }
      }
    } catch {
      console.warn("Reminder service unavailable");
    }
    if (!stopped) setTimeout(poll, 15000).unref();
  }
  poll();
  return () => {
    stopped = true;
  };
};
