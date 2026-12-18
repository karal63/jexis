import { cn } from "@/shared/lib/utils";
import type { CardStatus } from "./cardsApi";

export function CardThumbnail({ status, className }: { status: CardStatus; className?: string }) {
    return (
        <span
            aria-hidden="true"
            className={cn(
                "relative inline-block h-9 w-14 shrink-0 overflow-hidden rounded-md bg-linear-to-br from-[#477b58] to-[#142c20] shadow-sm",
                status !== "active" && "grayscale-80",
                className,
            )}
        >
            <span className="absolute -top-3 -right-6 size-14 rounded-full border border-white/25 ring-4 ring-white/10" />
            <span className="absolute top-2 left-2 h-1.5 w-2 rounded-[2px] bg-[#ebd8a4]" />
        </span>
    );
}
