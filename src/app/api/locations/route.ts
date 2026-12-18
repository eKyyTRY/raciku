import { securityJsonHeaders } from "@/lib/security/errors";
import { checkAuthRateLimitDistributed, resolveClientKey } from "@/lib/security/rate-limit";

const API_BASE = "https://www.emsifa.com/api-wilayah-indonesia/v2";

export async function GET(request: Request) {
  const clientKey = resolveClientKey(request);
  const rateLimit = await checkAuthRateLimitDistributed(`locations:${clientKey}`, 60);
  if (!rateLimit.allowed) {
    return Response.json(
      { error: "Terlalu banyak permintaan lokasi. Coba lagi sebentar." },
      { status: 429, headers: securityJsonHeaders({ "Retry-After": String(rateLimit.retryAfterSec) }) },
    );
  }

  const { searchParams } = new URL(request.url);
  const provinceId = searchParams.get("province");
  const path = provinceId === null
    ? "provinces.json"
    : /^\d{1,8}$/.test(provinceId)
      ? `regencies/${provinceId}.json`
      : null;

  if (!path) {
    return Response.json({ error: "Provinsi tidak valid." }, { status: 400, headers: securityJsonHeaders() });
  }

  try {
    const response = await fetch(`${API_BASE}/${path}`, {
      next: { revalidate: 86400 },
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) {
      return Response.json(
        { error: "Daftar lokasi sedang tidak tersedia." },
        { status: 502, headers: securityJsonHeaders() },
      );
    }

    return Response.json(await response.json(), {
      headers: securityJsonHeaders({
        "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800",
      }),
    });
  } catch {
    return Response.json(
      { error: "Tidak dapat mengambil daftar lokasi." },
      { status: 503, headers: securityJsonHeaders() },
    );
  }
}
