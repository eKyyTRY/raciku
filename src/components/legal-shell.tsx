import Link from "next/link";
import type { ReactNode } from "react";
import localFont from "next/font/local";
import {
  ArrowLeft,
  ChevronDown,
  FileText,
  ShieldCheck,
} from "lucide-react";
import { LegalNav } from "@/components/legal-nav";
import { RacikLogo } from "@/components/racik-logo";
import "./legal-shell.css";

const urbanist = localFont({
  src: "../app/fonts/Urbanist-latin.woff2",
  weight: "400 700",
  variable: "--legal-display-font",
});
const inter = localFont({
  src: "../app/fonts/Inter-latin.woff2",
  weight: "400 700",
});

export type LegalSection = {
  id: string;
  title: string;
  paragraphs?: string[];
  bullets?: string[];
};

type LegalShellProps = {
  kind: "terms" | "privacy";
  title: string;
  description: string;
  summary: string;
  updatedAt: string;
  sections: LegalSection[];
  footerNote?: ReactNode;
};

const LEGAL_LINKS = [
  { href: "/syarat-ketentuan", label: "Syarat & Ketentuan", key: "terms" },
  { href: "/kebijakan-privasi", label: "Kebijakan Privasi", key: "privacy" },
] as const;

function Brand() {
  return (
    <Link href="/" className="wordmark" aria-label="Raciku">
      <RacikLogo tone="brand" size={34} priority />
      Raciku
    </Link>
  );
}

export function LegalShell({
  kind,
  title,
  description,
  summary,
  updatedAt,
  sections,
  footerNote,
}: LegalShellProps) {
  return (
    <div className={`raciku-legal ${urbanist.variable} ${inter.className}`}>
      <LegalNav brand={<Brand />} />

      <main>
        <section className="legal-hero">
          <div className="legal-container">
            <Link href="/" className="back-link">
              <ArrowLeft size={14} aria-hidden="true" />
              Kembali ke Beranda
            </Link>
            <p className="eyebrow">
              <FileText size={12} aria-hidden="true" />
              Dokumen Hukum
            </p>
            <h1>{title}</h1>
            <p className="hero-description">{description}</p>
            <p className="hero-meta">
              Terakhir diperbarui {updatedAt} · Berlaku untuk seluruh pengguna
              Raciku
            </p>
          </div>
        </section>

        <div className="legal-container legal-grid">
          <aside className="legal-aside">
            <details className="toc-mobile">
              <summary>
                Daftar Isi
                <ChevronDown size={17} aria-hidden="true" />
              </summary>
              <div className="toc-body">
                <SectionLinks sections={sections} />
                <div className="toc-divider" />
                <div className="toc-docs">
                  {LEGAL_LINKS.map((item) => (
                    <Link
                      key={item.key}
                      href={item.href}
                      aria-current={kind === item.key ? "page" : undefined}
                    >
                      {item.label}
                    </Link>
                  ))}
                </div>
              </div>
            </details>

            <nav className="toc-desktop toc-card" aria-label="Daftar isi">
              <p className="toc-title">Daftar Isi</p>
              <SectionLinks sections={sections} />
              <div className="toc-divider" />
              <div className="toc-docs">
                {LEGAL_LINKS.map((item) => (
                  <Link
                    key={item.key}
                    href={item.href}
                    aria-current={kind === item.key ? "page" : undefined}
                  >
                    {item.label}
                  </Link>
                ))}
              </div>
            </nav>
          </aside>

          <article className="legal-article">
            <div className="summary-card">
              <span className="summary-icon">
                <ShieldCheck size={16} aria-hidden="true" />
              </span>
              <div>
                <p className="summary-title">Ringkasan singkat</p>
                <p className="summary-text">{summary}</p>
              </div>
            </div>

            <div className="legal-sections">
              {sections.map((section, index) => (
                <section
                  key={section.id}
                  id={section.id}
                  className="legal-section"
                >
                  <div className="section-head">
                    <span className="section-num" aria-hidden="true">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <h2>{section.title}</h2>
                  </div>

                  {section.paragraphs?.map((paragraph) => (
                    <p key={paragraph}>{paragraph}</p>
                  ))}

                  {section.bullets?.length ? (
                    <ul className="legal-bullets">
                      {section.bullets.map((bullet) => (
                        <li key={bullet}>{bullet}</li>
                      ))}
                    </ul>
                  ) : null}
                </section>
              ))}
            </div>

            {footerNote ? <div className="article-note">{footerNote}</div> : null}
          </article>
        </div>
      </main>
    </div>
  );
}

function SectionLinks({ sections }: { sections: LegalSection[] }) {
  return (
    <ol className="toc-list">
      {sections.map((section, index) => (
        <li key={section.id}>
          <a href={`#${section.id}`} className="toc-link">
            <span aria-hidden="true">
              {String(index + 1).padStart(2, "0")}
            </span>
            {section.title}
          </a>
        </li>
      ))}
    </ol>
  );
}
