"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Eye, EyeOff, KeyRound, Lock, X } from "lucide-react";
import { changeOwnPasswordAction } from "@/app/actions/auth";
import { PasswordRequirements } from "@/components/password-requirements";

export function ChangePasswordForm({ demo }: { demo: boolean }) {
  const [open, setOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  function openModal() {
    setError("");
    setMessage("");
    setOpen(true);
  }

  function closeModal() {
    if (pending) return;
    setOpen(false);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setError("");
    if (newPassword !== confirmPassword) {
      setError("Konfirmasi kata sandi baru belum sama.");
      return;
    }

    setPending(true);
    try {
      const result = await changeOwnPasswordAction({
        currentPassword,
        newPassword,
        confirmPassword,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setMessage("Kata sandi berhasil diperbarui.");
      window.setTimeout(() => setOpen(false), 900);
    } catch {
      setError("Perubahan kata sandi gagal. Coba lagi.");
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <section className="card p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-tint text-brand-deep">
              <KeyRound size={17} />
            </span>
            <div>
              <h2 className="text-[14px] font-bold tracking-[-0.015em] text-ink">
                Keamanan Akun
              </h2>
              <p className="text-[11px] font-medium text-muted">
                {demo
                  ? "Akun demo memakai kredensial bersama dan kata sandi dikunci."
                  : "Perbarui kata sandi masuk akun Anda kapan saja."}
              </p>
            </div>
          </div>

          {!demo ? (
            <button
              type="button"
              onClick={openModal}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-line bg-white px-4 text-[11.5px] font-semibold text-ink transition hover:border-brand/40 hover:bg-brand-tint"
            >
              <Lock size={14} className="text-muted" />
              Ubah Kata Sandi
            </button>
          ) : null}
        </div>
        {message && !open ? (
          <p
            role="status"
            className="mt-3 rounded-xl bg-emerald-50 px-3.5 py-2 text-[11px] font-semibold text-emerald-700"
          >
            {message}
          </p>
        ) : null}
      </section>

      {open ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="change-password-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-[2px]"
          onClick={closeModal}
        >
          <div
            className="w-full max-w-[440px] rounded-2xl border border-line bg-white p-5 shadow-[0_24px_60px_-20px_rgba(28,20,16,0.35)] sm:p-6"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3
                  id="change-password-title"
                  className="text-[16px] font-extrabold tracking-[-0.02em] text-ink"
                >
                  Ubah Kata Sandi
                </h3>
                <p className="mt-0.5 text-[11px] text-muted">
                  Kata sandi saat ini akan diverifikasi di server sebelum
                  disimpan.
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Tutup dialog ubah kata sandi"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted transition hover:bg-brand-tint hover:text-ink"
              >
                <X size={17} />
              </button>
            </div>

            <form onSubmit={submit} className="mt-4 space-y-3.5">
              <div>
                <label
                  htmlFor="cp-current"
                  className="block text-[11px] font-semibold text-ink"
                >
                  Kata sandi saat ini
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="cp-current"
                    type={showCurrent ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    value={currentPassword}
                    onChange={(event) => setCurrentPassword(event.target.value)}
                    className="field pr-11"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrent((v) => !v)}
                    aria-label={
                      showCurrent
                        ? "Sembunyikan kata sandi saat ini"
                        : "Lihat kata sandi saat ini"
                    }
                    className="absolute inset-y-0 right-0 grid w-11 place-items-center text-muted hover:text-ink"
                  >
                    {showCurrent ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="cp-new"
                  className="block text-[11px] font-semibold text-ink"
                >
                  Kata sandi baru
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="cp-new"
                    type={showNew ? "text" : "password"}
                    autoComplete="new-password"
                    required
                    value={newPassword}
                    onChange={(event) => setNewPassword(event.target.value)}
                    className="field pr-11"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNew((v) => !v)}
                    aria-label={
                      showNew
                        ? "Sembunyikan kata sandi baru"
                        : "Lihat kata sandi baru"
                    }
                    className="absolute inset-y-0 right-0 grid w-11 place-items-center text-muted hover:text-ink"
                  >
                    {showNew ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              <PasswordRequirements password={newPassword} compact />

              <div>
                <label
                  htmlFor="cp-confirm"
                  className="block text-[11px] font-semibold text-ink"
                >
                  Ulangi kata sandi baru
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="cp-confirm"
                    type={showConfirm ? "text" : "password"}
                    autoComplete="new-password"
                    required
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    className="field pr-11"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm((v) => !v)}
                    aria-label={
                      showConfirm
                        ? "Sembunyikan konfirmasi kata sandi"
                        : "Lihat konfirmasi kata sandi"
                    }
                    className="absolute inset-y-0 right-0 grid w-11 place-items-center text-muted hover:text-ink"
                  >
                    {showConfirm ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              {error ? (
                <p
                  role="alert"
                  className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-[11px] font-semibold text-rose-700"
                >
                  {error}
                </p>
              ) : null}
              {message ? (
                <p
                  role="status"
                  className="rounded-xl bg-emerald-50 px-3.5 py-2.5 text-[11px] font-semibold text-emerald-700"
                >
                  {message}
                </p>
              ) : null}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={pending}
                  className="min-h-[44px] rounded-full border border-line bg-white px-4 text-[11.5px] font-semibold text-muted transition hover:bg-brand-tint hover:text-ink"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={pending}
                  className="min-h-[44px] rounded-full bg-brand-deep px-5 text-[11.5px] font-bold text-white transition hover:bg-[#7c2d12] disabled:cursor-wait disabled:opacity-60"
                >
                  {pending ? "Menyimpan…" : "Simpan Kata Sandi"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </>
  );
}
