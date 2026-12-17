import { AuthFoldShell } from "@/components/auth-fold-shell";
import { EmailVerificationForm } from "@/components/email-verification-form";

export default function VerifyEmailPage() {
  return (
    <AuthFoldShell
      title="Verifikasi Email"
      subtitle="Satu langkah lagi untuk mengaktifkan akun Raciku Anda."
      greetingMain="Aktifkan akun"
      footerNote="RACIKU · VERIFIKASI AKUN"
    >
      <EmailVerificationForm />
    </AuthFoldShell>
  );
}
