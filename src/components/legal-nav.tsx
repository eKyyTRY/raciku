"use client";

import { useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";

export function LegalNav({ brand }: { brand: ReactNode }) {
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const Icon = open ? X : Menu;

  return (
    <header
      data-open={open}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          setOpen(false);
          toggle.current?.focus();
        }
      }}
      onClick={(event) => {
        if ((event.target as Element).closest("a")) setOpen(false);
      }}
    >
      <div className="frame nav-row">
        {brand}
        <button
          ref={toggle}
          type="button"
          aria-label={open ? "Tutup menu" : "Buka menu"}
          aria-expanded={open}
          aria-controls="legal-nav"
          onClick={() => setOpen(!open)}
        >
          <Icon size={19} aria-hidden="true" />
        </button>
        <nav id="legal-nav" aria-label="Navigasi utama">
          <Link href="/#beranda">Beranda</Link>
          <Link href="/#produk">Produk</Link>
          <Link href="/#konsultan">Konsultan AI</Link>
          <Link href="/#alur">Alur Kerja</Link>
          <Link href="/#faq">Tanya Jawab</Link>
          <Link href="/login" className="login-link nav-login-mobile">
            Masuk
          </Link>
          <div className="nav-action-mobile">
            <Link className="primary" href="/register">
              Daftar Sekarang
            </Link>
          </div>
        </nav>
        <div className="nav-action">
          <Link href="/login" className="login-link">
            Masuk
          </Link>
          <Link className="primary" href="/register">
            Daftar Sekarang
          </Link>
        </div>
      </div>
    </header>
  );
}
