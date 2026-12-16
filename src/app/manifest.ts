import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Raciku — Resep untung, bukan cuma rasa",
    short_name: "Raciku",
    description:
      "Platform manajemen bisnis F&B untuk UMKM: HPP, harga jual, stok, kasir, dan laba dalam satu alur.",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: "#FDFAF8",
    theme_color: "#EA580C",
    lang: "id",
    categories: ["business", "food", "productivity"],
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
