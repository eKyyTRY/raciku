import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft, FileText, ShieldCheck } from "lucide-react";
import { RacikLogo } from "@/components/racik-logo";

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
    <div className="min-h-screen bg-shell text-ink">
      <header className="sticky top-0 z-40 border-b border-line bg-shell/90 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-[1120px] items-center justify-between gap-3 px-5 sm:px-8">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-brand-deep text-white">
              <RacikLogo tone="white" size={22} priority />
            </span>
            <span className="text-[17px] font-extrabold tracking-[-0.025em] text-ink">
              Raciku
            </span>
            <span className="hidden text-[11px] font-semibold uppercase tracking-[0.14em] text-muted sm:inline">
              · Legal
            </span>
          </Link>

          <nav
            aria-label="Navigasi dokumen legal"
            className="hidden items-center gap-1 md:flex"
          >
            {LEGAL_LINKS.map((item) => (
              <Link
                key={item.key}
                href={item.href}
                aria-current={kind === item.key ? "page" : undefined}
                className={
                  kind === item.key
                    ? "rounded-lg bg-white px-3 py-2 text-[12.5px] font-bold text-brand-deep"
                    : "rounded-lg px-3 py-2 text-[12.5px] font-medium text-muted transition hover:bg-white hover:text-ink"
                }
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <Link
              href="/login"
              className="inline-flex min-h-[40px] items-center rounded-lg border border-line bg-white px-3.5 text-[12px] font-bold text-ink transition hover:bg-brand-tint"
            >
              Masuk
            </Link>
            <Link
              href="/register"
              className="inline-flex min-h-[40px] items-center rounded-lg bg-brand-deep px-3.5 text-[12px] font-bold text-white transition hover:bg-[#7c2d12]"
            >
              Daftar
            </Link>
          </div>
        </div>
      </header>

      <main>
        <section className="border-b border-line bg-white">
          <div className="mx-auto w-full max-w-[1120px] px-5 py-10 sm:px-8 sm:py-14">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-brand-deep transition hover:text-brand"
            >
              <ArrowLeft size={14} aria-hidden="true" />
              Kembali ke Beranda
            </Link>

            <div className="mt-5 max-w-[720px]">
              <p className="inline-flex items-center gap-1.5 rounded-full border border-line bg-brand-tint px-3 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-brand-deep">
                <FileText size={12} aria-hidden="true" />
                Dokumen Hukum
              </p>
              <h1 className="mt-3 text-balance text-[32px] font-extrabold leading-[1.1] tracking-[-0.035em] text-ink sm:text-[42px]">
                {title}
              </h1>
              <p className="mt-3 text-pretty text-[15px] leading-[1.7] text-muted">
                {description}
              </p>
              <p className="mt-4 text-[12px] font-medium text-muted">
                Terakhir diperbarui {updatedAt} · Berlaku untuk seluruh pengguna
                Raciku
              </p>
            </div>
          </div>
        </section>

        <div className="mx-auto grid w-full max-w-[1120px] gap-8 px-5 py-8 sm:px-8 sm:py-12 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-12">
          <aside className="lg:sticky lg:top-24 lg:self-start">
            <details className="rounded-xl border border-line bg-white p-4 lg:hidden">
              <summary className="cursor-pointer text-[12.5px] font-bold text-ink">
                Daftar Isi
              </summary>
              <SectionLinks sections={sections} />
            </details>

            <nav
              aria-label="Daftar isi"
              className="hidden rounded-xl border border-line bg-white p-4 lg:block"
            >
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">
                Daftar Isi
              </p>
              <SectionLinks sections={sections} />
              <div className="mt-4 border-t border-line pt-3">
                {LEGAL_LINKS.map((item) => (
                  <Link
                    key={item.key}
                    href={item.href}
                    className={
                      kind === item.key
                        ? "block rounded-lg px-2 py-1.5 text-[12px] font-bold text-brand-deep"
                        : "block rounded-lg px-2 py-1.5 text-[12px] font-medium text-muted transition hover:bg-brand-tint hover:text-ink"
                    }
                  >
                    {item.label}
                  </Link>
                ))}
              </div>
            </nav>
          </aside>

          <article className="min-w-0 rounded-2xl border border-line bg-white p-5 shadow-[0_18px_50px_-38px_rgba(28,20,16,0.35)] sm:p-8 lg:p-10">
            <div className="flex items-start gap-3 rounded-xl border border-line bg-brand-tint px-4 py-3.5">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white text-brand-deep">
                <ShieldCheck size={16} aria-hidden="true" />
              </span>
              <div>
                <p className="text-[12px] font-bold text-ink">Ringkasan singkat</p>
                <p className="mt-1 text-[13px] leading-[1.65] text-muted">
                  {summary}
                </p>
              </div>
            </div>

            <div className="mt-8 space-y-9">
              {sections.map((section, index) => (
                <section
                  key={section.id}
                  id={section.id}
                  className="scroll-mt-24"
                >
                  <div className="flex items-baseline gap-3">
                    <span className="tabular text-[11.5px] font-bold text-brand">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <h2 className="text-[18px] font-extrabold tracking-[-0.02em] text-ink sm:text-[19px]">
                      {section.title}
                    </h2>
                  </div>

                  {section.paragraphs?.map((paragraph) => (
                    <p
                      key={paragraph}
                      className="mt-3 text-[13.5px] leading-[1.75] text-muted"
                    >
                      {paragraph}
                    </p>
                  ))}

                  {section.bullets?.length ? (
                    <ul className="mt-3 space-y-2">
                      {section.bullets.map((bullet) => (
                        <li
                          key={bullet}
                          className="flex gap-2.5 text-[13.5px] leading-[1.7] text-muted"
                        >
                          <span
                            aria-hidden="true"
                            className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full bg-brand"
                          />
                          <span>{bullet}</span>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </section>
              ))}
            </div>

            {footerNote ? (
              <div className="mt-10 rounded-xl border border-line bg-shell px-4 py-4 text-[12.5px] leading-[1.7] text-muted">
                {footerNote}
              </div>
            ) : null}
          </article>
        </div>
      </main>

      <footer className="border-t border-line bg-white">
        <div className="mx-auto flex w-full max-w-[1120px] flex-wrap items-center justify-between gap-4 px-5 py-7 text-[12px] text-muted sm:px-8">
          <div className="flex items-center gap-2 font-semibold text-ink">
            <RacikLogo tone="deep" size={18} />
            <span>Raciku</span>
            <span className="font-normal text-muted">
              · Manajemen Usaha Kuliner UMKM
            </span>
          </div>
          <nav
            aria-label="Tautan footer"
            className="flex flex-wrap items-center gap-x-5 gap-y-2"
          >
            {LEGAL_LINKS.map((item) => (
              <Link
                key={item.key}
                href={item.href}
                className="transition hover:text-ink"
              >
                {item.label}
              </Link>
            ))}
            <Link href="/" className="transition hover:text-ink">
              Beranda
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}

function SectionLinks({ sections }: { sections: LegalSection[] }) {
  return (
    <ol className="mt-3 space-y-0.5">
      {sections.map((section, index) => (
        <li key={section.id}>
          <a
            href={`#${section.id}`}
            className="flex gap-2 rounded-lg px-2 py-1.5 text-[12px] font-medium text-muted transition hover:bg-brand-tint hover:text-brand-deep"
          >
            <span className="tabular w-4 shrink-0 text-[11px] font-bold text-[#b5a397]">
              {String(index + 1).padStart(2, "0")}
            </span>
            <span>{section.title}</span>
          </a>
        </li>
      ))}
    </ol>
  );
}
