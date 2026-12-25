# @reinvy/sdk 1.1

Klien server untuk API internal Core. Gunakan Node 24. Jangan menaruh service key di aplikasi klien.

```js
const { ReinvyClient } = require("@reinvy/sdk");
const client = new ReinvyClient({
  baseUrl: process.env.REINVY_CORE_URL,
  serviceKey: process.env.REINVY_SERVICE_KEY
});
async function run() {
  const scope = { source: "telegram", user_id: "123", room: "dm", session: "default" };
  await client.workspace({ ...scope, action: "add", kind: "fact", text: "Bahasa saya Indonesia." });
  for await (const event of client.stream({ ...scope, message: "Halo" })) {
    if (event.type === "delta") process.stdout.write(event.data.text);
  }
}
run().catch(console.error);
```

Lihat src/index.d.ts untuk tipe lengkap. Gunakan signal untuk pembatalan dan idempotencyKey unik per aksi chat tersimpan. Kode 409 berarti konflik atau hasil sebelumnya belum pasti. Mode temporary tidak menerima kunci idempotensi. Error mengandung code dan status. Tokenisasi streaming selesai saat menerima done.

Jalankan npm ci, npm test, lalu npm pack untuk membuat tarball mandiri. Konsumen menyimpan tarball versi tetap dalam vendor/ sampai tersedia registry privat. Saat merilis perubahan, naikkan versi, ganti tarball, jalankan npm install pada tiap konsumen, periksa lockfile dan tes SDK serta konsumen. Jangan publish ke registry publik.
