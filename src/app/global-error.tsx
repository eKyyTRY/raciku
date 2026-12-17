"use client";

function safeDigest(digest?: string): string {
  if (digest && /^[A-Za-z0-9_-]{4,32}$/.test(digest)) {
    return digest;
  }
  return "RCK-GLOBAL-BOUNDARY";
}

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const refCode = safeDigest(error?.digest);

  return (
    <html lang="id">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "24px 16px",
          backgroundColor: "#FDFAF8",
          color: "#1C1410",
          fontFamily: "system-ui, -apple-system, sans-serif",
        }}
      >
        <section
          style={{
            width: "100%",
            maxWidth: "520px",
            backgroundColor: "#FFFFFF",
            border: "1px solid #EFE3DA",
            borderRadius: "16px",
            padding: "28px",
            boxShadow: "0 1px 3px rgba(28, 20, 16, 0.06)",
          }}
        >
          <p
            style={{
              margin: 0,
              fontSize: "12px",
              fontWeight: 700,
              letterSpacing: "0.12em",
              textTransform: "uppercase",
              color: "#6B5A50",
            }}
          >
            Pemulihan Aplikasi · Kode {refCode}
          </p>
          <h1
            style={{
              margin: "8px 0 0",
              fontSize: "26px",
              fontWeight: 800,
              lineHeight: 1.2,
              letterSpacing: "-0.02em",
              color: "#1C1410",
            }}
          >
            Raciku sedang memulihkan sesi Anda
          </h1>
          <p
            style={{
              margin: "12px 0 0",
              fontSize: "14px",
              lineHeight: 1.6,
              color: "#6B5A50",
            }}
          >
            Terjadi gangguan tampilan di tingkat aplikasi. Data kasir, stok
            Moving Average, dan laporan lokal perangkat Anda tetap aman.
          </p>
          <div style={{ marginTop: "24px", display: "flex", gap: "10px", flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => reset()}
              style={{
                minHeight: "44px",
                padding: "0 20px",
                borderRadius: "9999px",
                border: "none",
                backgroundColor: "#EA580C",
                color: "#FFFFFF",
                fontSize: "13px",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              Muat Ulang Aplikasi
            </button>
          </div>
        </section>
      </body>
    </html>
  );
}
