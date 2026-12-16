import Image from "next/image";

export type RacikLogoTone = "white" | "brand" | "deep";

const TONE_SRC: Record<RacikLogoTone, string> = {
  white: "/racik-mark-white.png",
  brand: "/racik-mark-brand.png",
  deep: "/racik-mark-deep.png",
};

export function RacikLogo({
  tone = "white",
  size = 22,
  className = "",
  priority = false,
}: {
  tone?: RacikLogoTone;
  size?: number;
  className?: string;
  priority?: boolean;
}) {
  return (
    <Image
      src={TONE_SRC[tone]}
      alt="Logo Raciku"
      width={size}
      height={size}
      priority={priority}
      className={`object-contain select-none ${className}`}
    />
  );
}
