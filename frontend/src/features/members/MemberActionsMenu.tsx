import * as Menu from "@radix-ui/react-dropdown-menu";
import { Ellipsis } from "lucide-react";
import { useRef } from "react";
import { useI18n } from "@/shared/i18n/useI18n";
import { cn } from "@/shared/lib/utils";
import { MemberActionIcon, type MemberAction } from "./MemberActionDialog";

type RowAction = Exclude<MemberAction, { type: "add" }>;

export function MemberActionsMenu({
    member,
    canEditRole,
    onSelect,
}: {
    member: RowAction["member"];
    canEditRole: boolean;
    onSelect: (action: RowAction) => void;
}) {
    const { t } = useI18n();
    const trigger = useRef<HTMLButtonElement>(null);
    const openingDialog = useRef(false);
    const isOwner = member.account.owner.id === member.user.id;
    const actions: RowAction["type"][] = ["name"];
    if (!isOwner && canEditRole) actions.push("role");
    if (!isOwner) actions.push("remove");

    return (
        <Menu.Root modal={false}>
            <Menu.Trigger asChild>
                <button
                    ref={trigger}
                    type="button"
                    aria-label={t("team.actionsFor", {
                        name: member.effectiveDisplayName || member.user.email,
                    })}
                    className="grid size-9 cursor-pointer place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring data-[state=open]:bg-accent"
                >
                    <Ellipsis size={18} aria-hidden="true" />
                </button>
            </Menu.Trigger>
            <Menu.Portal>
                <Menu.Content
                    align="end"
                    sideOffset={4}
                    collisionPadding={8}
                    className="z-40 min-w-48 rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-lg"
                    onCloseAutoFocus={(event) => {
                        if (openingDialog.current) event.preventDefault();
                        openingDialog.current = false;
                    }}
                >
                    {actions.map((type) => (
                        <Menu.Item
                            key={type}
                            className={cn(
                                "flex min-h-9 cursor-pointer items-center gap-2 rounded-md px-2.5 text-sm outline-none data-highlighted:bg-accent",
                                type === "remove" && "text-danger data-highlighted:bg-danger-bg",
                            )}
                            onSelect={() => {
                                openingDialog.current = true;
                                trigger.current?.focus({ preventScroll: true });
                                onSelect({ type, member });
                            }}
                        >
                            <MemberActionIcon type={type} />
                            {t(`team.action.${type}`)}
                        </Menu.Item>
                    ))}
                </Menu.Content>
            </Menu.Portal>
        </Menu.Root>
    );
}
