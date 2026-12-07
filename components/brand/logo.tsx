import Image from "next/image";
import { cn } from "@/lib/cn";

/**
 * Official NotCooked logo. Both theme variants are rendered and CSS shows the
 * right one, so there's no flash while the theme resolves.
 */
export function Logo({
  variant = "row",
  height = 32,
  className,
  priority,
}: {
  variant?: "row" | "stacked" | "icon";
  height?: number;
  className?: string;
  priority?: boolean;
}) {
  const files = {
    row: { light: "logo-row-light.png", dark: "logo-row-dark.png", ratio: 476 / 120 },
    stacked: { light: "logo-stacked-light.png", dark: "logo-stacked-dark.png", ratio: 571 / 430 },
    icon: { light: "icon-light.png", dark: "icon-dark.png", ratio: 344 / 318 },
  }[variant];
  const width = Math.round(height * files.ratio);
  return (
    <span className={cn("relative inline-block shrink-0", className)} style={{ width, height }}>
      <Image
        src={`/brand/${files.light}`}
        alt="NotCooked"
        width={width}
        height={height}
        priority={priority}
        className="block dark:hidden"
      />
      <Image
        src={`/brand/${files.dark}`}
        alt="NotCooked"
        width={width}
        height={height}
        priority={priority}
        className="hidden dark:block"
      />
    </span>
  );
}
