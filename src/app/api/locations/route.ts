const API_BASE = "https://www.emsifa.com/api-wilayah-indonesia/v2";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const provinceId = searchParams.get("province");
  const path = provinceId === null
    ? "provinces.json"
    : /^[0-9.]+$/.test(provinceId)
      ? `regencies/${provinceId}.json`
      : null;

  if (!path) {
    return Response.json({ error: "Provinsi tidak valid." }, { status: 400 });
  }

  try {
    const response = await fetch(`${API_BASE}/${path}`, {
      next: { revalidate: 86400 },
      headers: { Accept: "application/json" },
    });
    if (!response.ok) {
      return Response.json(
        { error: "Daftar lokasi sedang tidak tersedia." },
        { status: 502 },
      );
    }

    return Response.json(await response.json(), {
      headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800" },
    });
  } catch {
    return Response.json(
      { error: "Tidak dapat mengambil daftar lokasi." },
      { status: 503 },
    );
  }
}
