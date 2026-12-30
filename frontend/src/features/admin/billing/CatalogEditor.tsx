import { useState, type FormEvent } from "react";
import { ArrowRight, LockKeyhole, Trash2 } from "lucide-react";
import { useI18n } from "@/shared/i18n/useI18n";
import { Button } from "@/shared/ui/button";
import { Dialog } from "@/shared/ui/dialog";
import { listFieldClass } from "@/shared/ui/server-list";
import type { Definition } from "./Assignments";
import { useBillingAction } from "./BillingAction";
import { resourceKeys, type Plan } from "./plan";

type EditorProps = { refresh: () => void; close: () => void } & (
    | { kind: "plan"; plan?: Plan; definition?: never }
    | { kind: "definition"; definition?: Definition; plan?: never }
);

export function CatalogEditor({ plan, definition, kind, refresh, close }: EditorProps) {
    const { t } = useI18n();
    const { review, dialog, busy } = useBillingAction(refresh);
    const item = plan ?? definition;
    const product = kind === "plan";
    const title = t(
        product
            ? plan
                ? "billing.editPlan"
                : "billing.createPlan"
            : definition
              ? "billing.editDefinition"
              : "billing.createDefinition",
    );
    const [draft, setDraft] = useState({
        name: plan?.name ?? "",
        code: plan?.code ?? "",
        key: definition?.key ?? "",
        type: definition?.type ?? "",
        description: item?.description ?? "",
    });
    const resourceIndex = resourceKeys.indexOf(draft.key.trim());
    const isLimit = !product && resourceIndex >= 0;
    const [visible, setVisible] = useState(definition?.showInCatalog ?? true);
    const [order, setOrder] = useState(definition?.displayOrder?.toString());
    const displayOrder = order ?? String((resourceIndex + 1) * 10);
    const url = (product ? "/admin/plans" : "/admin/entitlements") + (item ? "/" + item.id : "");
    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const body = Object.fromEntries(
            Array.from(new FormData(event.currentTarget), ([key, value]) => [
                key,
                String(value).trim(),
            ]),
        );
        review({
            title,
            url,
            method: item ? (product ? "PATCH" : "PUT") : "POST",
            body: isLimit
                ? {
                      ...body,
                      showInCatalog: visible,
                      displayOrder: Number(displayOrder || definition?.displayOrder || 0),
                  }
                : body,
            target: item?.id ?? (product ? body.name : body.key),
            impact: (
                <>
                    <strong>
                        {product ? body.name + " · " + body.code : body.key + " · " + body.type}
                    </strong>
                    <p>{body.description}</p>
                    {isLimit && (
                        <p>
                            {visible
                                ? t("billing.catalogPosition", { order: displayOrder })
                                : t("billing.catalogHidden")}
                        </p>
                    )}
                    <p>
                        {t(
                            item
                                ? "billing.changeDetails"
                                : product
                                  ? "billing.newDraft"
                                  : "billing.define",
                        )}
                    </p>
                </>
            ),
        });
    }

    function field(name: "name" | "code" | "key" | "type", label: string) {
        const locked = !!item && (name === "code" || name === "key");
        return (
            <label className="grid gap-1.5 text-sm font-medium">
                <span className="flex items-center gap-1.5">
                    {label}
                    {locked && <LockKeyhole size={13} aria-hidden="true" />}
                </span>
                <input
                    className={
                        listFieldClass +
                        " min-h-10 font-normal read-only:bg-muted read-only:text-muted-foreground"
                    }
                    name={name}
                    value={draft[name]}
                    maxLength={255}
                    required
                    readOnly={locked}
                    tabIndex={locked ? -1 : undefined}
                    pattern=".*\S.*"
                    onChange={(event) => setDraft({ ...draft, [name]: event.target.value })}
                />
            </label>
        );
    }

    if (dialog && !busy) return dialog;
    return (
        <Dialog
            title={title}
            description={t(
                item
                    ? "billing.changeDetails"
                    : product
                      ? "billing.newDraft"
                      : "billing.definitionHelp",
            )}
            onClose={() => {
                if (!busy) close();
            }}
        >
            {busy ? (
                dialog
            ) : (
                <form className="mt-5 space-y-4" onSubmit={submit}>
                    {product ? (
                        <>
                            {field("name", t("billing.name"))}
                            {field("code", t("billing.code"))}
                        </>
                    ) : (
                        <>
                            {field("key", t("billing.key"))}
                            {field("type", t("billing.type"))}
                        </>
                    )}
                    <label className="grid gap-1.5 text-sm font-medium">
                        {t("billing.description")}
                        <textarea
                            name="description"
                            rows={3}
                            className={listFieldClass + " resize-y py-2 font-normal"}
                            maxLength={255}
                            placeholder={t("billing.optional")}
                            value={draft.description}
                            onChange={(event) =>
                                setDraft({ ...draft, description: event.target.value })
                            }
                        />
                    </label>
                    {isLimit && (
                        <div className="space-y-3 rounded-lg bg-muted p-3 text-sm">
                            <label className="flex items-center gap-2 font-medium">
                                <input
                                    type="checkbox"
                                    checked={visible}
                                    onChange={(event) => setVisible(event.target.checked)}
                                />
                                {t("billing.showInCatalog")}
                            </label>
                            {visible && (
                                <label className="flex items-center justify-between gap-3">
                                    {t("billing.displayOrder")}
                                    <input
                                        className={listFieldClass + " max-w-24 bg-card"}
                                        type="number"
                                        min={0}
                                        max={2147483647}
                                        required
                                        value={displayOrder}
                                        onChange={(event) => setOrder(event.target.value)}
                                    />
                                </label>
                            )}
                            {draft.key.trim() === "max_members" && (
                                <p className="text-muted-foreground">
                                    {t("billing.sharedMemberLimit")}
                                </p>
                            )}
                        </div>
                    )}
                    <div className="flex flex-wrap items-center justify-end gap-2 border-t pt-4">
                        {definition && (
                            <button
                                type="button"
                                className="mr-auto rounded-md p-2.5 text-danger hover:bg-danger-bg"
                                title={t("billing.delete")}
                                aria-label={t("billing.delete")}
                                onClick={() =>
                                    review({
                                        method: "DELETE",
                                        title: t("billing.delete"),
                                        target: definition.key + " · " + definition.id,
                                        impact: t("billing.deleteHelp"),
                                        url,
                                    })
                                }
                            >
                                <Trash2 size={17} aria-hidden="true" />
                            </button>
                        )}
                        <Button variant="secondary" className="min-h-10 px-3" onClick={close}>
                            {t("mfa.cancel")}
                        </Button>
                        <Button type="submit" className="min-h-10 px-4">
                            {t("billing.review")} <ArrowRight size={15} aria-hidden="true" />
                        </Button>
                    </div>
                </form>
            )}
        </Dialog>
    );
}
