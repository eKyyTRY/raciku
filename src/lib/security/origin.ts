export function isSameOriginRequest(request: Request): boolean {
  const origin = request.headers.get("origin")?.trim();
  const host = request.headers.get("host")?.trim();
  if (!origin || !host) return false;

  try {
    const parsed = new URL(origin);
    return (parsed.protocol === "https:" || parsed.protocol === "http:") &&
      parsed.host.toLowerCase() === host.toLowerCase();
  } catch {
    return false;
  }
}
