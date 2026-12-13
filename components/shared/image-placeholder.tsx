import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Görseli girilmemiş kartlarda görselin yerini tutar. SanityImage görsel
 * yokken hiçbir şey basmadığı için kartın üstünde boş, koyu bir kutu
 * kalıyordu; ekip kartlarındaki kişi ikonuyla aynı yaklaşım.
 */
export function ImagePlaceholder({
  icon: Icon,
  className,
}: {
  icon: LucideIcon;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "text-muted-foreground/40 flex size-full items-center justify-center",
        className,
      )}
    >
      <Icon className="size-12" aria-hidden />
    </div>
  );
}
