"use client";

import { AuthFoldShell } from "@/components/auth-fold-shell";
import { RequestPasswordResetForm } from "@/components/password-recovery-forms";

export default function ForgotPasswordPage() {
  return (
    <AuthFoldShell
      title="Pulihkan Kata Sandi"
      subtitle="Masukkan email akun. Jika terdaftar, kami akan mengirim tautan reset yang berlaku 30 menit."
      greetingMain="Pulihkan akun"
      footerNote="RACIKU · PEMULIHAN AKUN"
    >
      <RequestPasswordResetForm />
    </AuthFoldShell>
  );
}
