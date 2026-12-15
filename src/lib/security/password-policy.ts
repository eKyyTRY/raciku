export interface PasswordRuleResult {
  id:
    | "alphanumeric8"
    | "uppercase"
    | "lowercase"
    | "number"
    | "special";
  label: string;
  passed: boolean;
}

export interface PasswordEvaluation {
  valid: boolean;
  passedCount: number;
  totalRules: number;
  strengthLabel: "Belum diisi" | "Lemah" | "Cukup" | "Kuat";
  rules: PasswordRuleResult[];
  firstError: string | null;
}

const MIN_ALPHANUMERIC = 8;
export const MAX_PASSWORD_LENGTH = 128;

export function evaluatePassword(password: string): PasswordEvaluation {
  const alnumCount = (password.match(/[A-Za-z0-9]/g) ?? []).length;
  const hasUppercase = /[A-Z]/.test(password);
  const hasLowercase = /[a-z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const hasSpecial = /[^A-Za-z0-9\s]/.test(password);

  const rules: PasswordRuleResult[] = [
    {
      id: "alphanumeric8",
      label: "Minimal 8 karakter alfanumerik (huruf & angka)",
      passed: alnumCount >= MIN_ALPHANUMERIC,
    },
    {
      id: "uppercase",
      label: "Minimal 1 huruf besar (A–Z)",
      passed: hasUppercase,
    },
    {
      id: "lowercase",
      label: "Minimal 1 huruf kecil (a–z)",
      passed: hasLowercase,
    },
    {
      id: "number",
      label: "Minimal 1 angka (0–9)",
      passed: hasNumber,
    },
    {
      id: "special",
      label: "Minimal 1 karakter spesial (!@#$%^&*._-)",
      passed: hasSpecial,
    },
  ];

  const passedCount = rules.filter((r) => r.passed).length;
  const tooLong = password.length > MAX_PASSWORD_LENGTH;
  const valid = passedCount === rules.length && !tooLong;

  let strengthLabel: PasswordEvaluation["strengthLabel"] = "Belum diisi";
  if (password.length > 0) {
    if (passedCount <= 2) strengthLabel = "Lemah";
    else if (passedCount <= 4) strengthLabel = "Cukup";
    else strengthLabel = "Kuat";
  }

  let firstError: string | null = null;
  if (tooLong) {
    firstError = `Kata sandi maksimal ${MAX_PASSWORD_LENGTH} karakter.`;
  } else {
    const failed = rules.find((r) => !r.passed);
    if (failed) {
      firstError = `Kata sandi belum memenuhi syarat: ${failed.label.toLowerCase()}.`;
    }
  }

  return {
    valid,
    passedCount,
    totalRules: rules.length,
    strengthLabel,
    rules,
    firstError,
  };
}

export function validatePasswordStrength(
  password: string,
): { ok: true } | { ok: false; error: string } {
  const result = evaluatePassword(password);
  if (!result.valid) {
    return {
      ok: false,
      error:
        result.firstError ??
        "Kata sandi belum memenuhi syarat keamanan yang ditentukan.",
    };
  }
  return { ok: true };
}
