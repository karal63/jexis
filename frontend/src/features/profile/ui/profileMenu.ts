import { useAppSelector } from "@/app/hooks";

export const profileMenuStyles = {
    panel: "z-50 w-72 max-w-[calc(100vw-2rem)] rounded-xl border bg-popover p-1 text-popover-foreground shadow-xl motion-safe:animate-in motion-safe:animation-duration-150 motion-safe:fade-in",
    item: "flex min-h-8 items-center gap-2.5 rounded-md px-3 text-sm hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring",
    separator: "my-1 border-t border-border",
    themes: "w-40 rounded-xl border bg-popover p-1 shadow-xl motion-safe:animate-in motion-safe:animation-duration-150 motion-safe:fade-in",
};

export function useProfileIdentity() {
    const user = useAppSelector((state) => state.session.user);
    const firstName = user?.firstName?.trim();
    const lastName = user?.lastName?.trim();
    const fullName = [firstName, lastName].filter(Boolean).join(" ");
    const initials =
        [firstName?.[0], lastName?.[0]].filter(Boolean).join("").toUpperCase() ||
        user?.email?.[0]?.toUpperCase() ||
        "?";
    return { user, fullName, initials };
}
