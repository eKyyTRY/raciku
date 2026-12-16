"use client";

import { AuthFoldShell } from "@/components/auth-fold-shell";
import { ResetPasswordForm } from "@/components/password-recovery-forms";

export default function ResetPasswordPage() {
  return (
    <AuthFoldShell
      title="Buat Kata Sandi Baru"
      subtitle="Pilih kata sandi baru untuk akun Raciku Anda."
      greetingMain="Satu langkah lagi"
      footerNote="RACIKU · PEMULIHAN AKUN"
    >
      <ResetPasswordForm />
    </AuthFoldShell>
  );
}
