// Belum ada logo resmi. Browser selalu meminta /favicon.ico; jawab 204 agar tidak menjadi 404 yang memenuhi log.
// Ganti dengan berkas ikon di public/ bila logo tersedia, lalu hapus rute ini.
export function loader() {
  return new Response(null, { status: 204, headers: { 'Cache-Control': 'public, max-age=86400' } })
}
