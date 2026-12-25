import { useState, type ReactNode } from "react";
import {
    ArrowLeft,
    ArrowRight,
    CreditCard,
    History,
    Pencil,
    Plus,
    RefreshCw,
    Search,
    SlidersHorizontal,
    Users,
    Wallet,
} from "lucide-react";
import { Link } from "react-router-dom";

import { useI18n } from "@/shared/i18n/useI18n";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { listFieldClass } from "@/shared/ui/server-list";
import { useAdminAccess, useAdminRead } from "../access";
import { ActionHistory } from "../AdminActions";
import { ReadState } from "../company";
import { linkStyle } from "../companyInfo";
import type { Definition } from "./Assignments";
import { CatalogEditor } from "./CatalogEditor";
import { PlanDetails } from "./PlanDetails";
import { usePriceFormat, type Plan } from "./plan";

type Refresh = { refresh: () => void };

function CatalogHeader({
    title,
    description,
    refresh,
    action,
    badge,
}: Refresh & {
    title: string;
    description?: ReactNode;
    action?: ReactNode;
    badge?: ReactNode;
}) {
    const { t } = useI18n();
    return (
        <header className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 flex-[1_1_22rem] space-y-2 wrap-anywhere">
                <div className="flex flex-wrap items-center gap-3">
                    <h1 className="font-display text-3xl font-bold tracking-tight">{title}</h1>
                    {badge}
                </div>
                {description && (
                    <div className="text-sm leading-6 text-muted-foreground">{description}</div>
                )}
            </div>
            <div className="flex items-center gap-2">
                <Button
                    aria-label={t("audit.refresh")}
                    title={t("audit.refresh")}
                    variant="secondary"
                    className="size-10 min-h-10 bg-card p-0 text-muted-foreground"
                    onClick={refresh}
                >
                    <RefreshCw size={16} aria-hidden="true" />
                </Button>
                {action}
            </div>
        </header>
    );
}

function CatalogSearch({
    label,
    value,
    onChange,
}: {
    label: string;
    value: string;
    onChange: (value: string) => void;
}) {
    return (
        <label className="relative min-w-0 flex-1 @xl:max-w-xs">
            <Search
                size={16}
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
            />
            <input
                type="search"
                aria-label={label}
                placeholder={label}
                value={value}
                onChange={(event) => onChange(event.target.value)}
                className={cn(listFieldClass, "min-h-10 bg-card pl-9")}
            />
        </label>
    );
}

function EmptyCatalog({ message, reset }: { message: string; reset?: () => void }) {
    const { t } = useI18n();
    return (
        <div
            role="status"
            className="flex flex-col items-center gap-3 rounded-xl border border-dashed bg-card px-4 py-14 text-sm text-muted-foreground"
        >
            {message}
            {reset && (
                <Button variant="secondary" size="small" onClick={reset}>
                    {t("list.clear")}
                </Button>
            )}
        </div>
    );
}

function PlanStatus({ status }: Pick<Plan, "status">) {
    const { t } = useI18n();
    const draft = status === "DRAFT";
    return (
        <span
            className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium",
                draft ? "bg-muted text-muted-foreground" : "bg-brand-leaf/10 text-brand-leaf",
            )}
        >
            <span
                className={cn("size-1.5 rounded-full", draft ? "bg-current" : "bg-emerald-500")}
            />
            {t(draft ? "billing.draft" : "billing.published")}
        </span>
    );
}

// The local, recurring and custom plans have distinct silhouettes.
function PlanMark({ code }: Pick<Plan, "code">) {
    const free = code === "free";
    const custom = code.toLowerCase() === "enterprise";
    const layers = free ? [5] : custom ? [12, 6, 0] : [9, 2];
    return (
        <svg
            aria-hidden="true"
            viewBox="0 0 44 44"
            className={cn(
                "size-12",
                free ? "text-sky-600" : custom ? "text-violet-500" : "text-emerald-600",
            )}
        >
            {layers.map((y, i) => (
                <g
                    key={y}
                    transform={`translate(0 ${y})`}
                    stroke="currentColor"
                    strokeLinejoin="round"
                    strokeWidth="1.25"
                >
                    <path fill="currentColor" d="M3 13v5l19 10 19-10v-5L22 4Z" />
                    <path fill="white" fillOpacity=".32" stroke="none" d="M3 13v5l19 10v-5Z" />
                    <path fill="white" d="M3 13 22 3l19 10-19 10Z" />
                    <path
                        fill="currentColor"
                        fillOpacity={i === layers.length - 1 ? ".2" : ".5"}
                        d="M3 13 22 3l19 10-19 10Z"
                    />
                </g>
            ))}
        </svg>
    );
}

function PlanCard({ plan }: { plan: Plan }) {
    const { t, priceAmount, period } = usePriceFormat();
    const price = plan.defaultPrice;
    return (
        <Link
            to={"/admin/plans/" + plan.id}
            className="group flex min-w-0 flex-col rounded-2xl border bg-card p-5 wrap-anywhere shadow-xs transition hover:border-brand-leaf/50 hover:shadow-sm focus-visible:outline-ring"
        >
            <div className="flex items-start justify-between gap-3">
                <PlanMark code={plan.code} />
                <PlanStatus status={plan.status} />
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <h2 className="font-display text-xl font-bold tracking-tight">{plan.name}</h2>
                {plan.code.toLowerCase() !== plan.name.toLowerCase() && (
                    <code className="text-xs text-muted-foreground">{plan.code}</code>
                )}
            </div>
            {plan.description && (
                <p className="mt-1.5 line-clamp-2 text-sm leading-5 text-muted-foreground">
                    {plan.description}
                </p>
            )}
            <div className="mt-auto pt-6">
                <div className="flex items-center justify-between gap-3 border-t pt-4">
                    <div className="flex min-h-7 flex-wrap items-baseline content-center gap-x-1.5">
                        {price ? (
                            <>
                                <strong className="text-xl font-semibold tracking-tight tabular-nums">
                                    {priceAmount(price)}
                                </strong>
                                <span className="text-sm text-muted-foreground">
                                    / {period(price)}
                                </span>
                            </>
                        ) : (
                            <span className="text-sm font-medium">
                                {t(
                                    plan.code.toLowerCase() === "enterprise"
                                        ? "subscriptions.customPrice"
                                        : "billing.noDefault",
                                )}
                            </span>
                        )}
                    </div>
                    <ArrowRight
                        size={18}
                        aria-hidden="true"
                        className="shrink-0 text-muted-foreground group-hover:text-brand-leaf motion-safe:transition-transform motion-safe:group-hover:translate-x-1"
                    />
                </div>
            </div>
        </Link>
    );
}

export function Plans({ id, refresh }: Refresh & { id?: string }) {
    const { can } = useAdminAccess();
    const { t } = useI18n();
    const result = useAdminRead<Plan[]>("/admin/plans");
    const [editing, setEditing] = useState(false);
    const rows = result.currentData;
    if (!rows) return <ReadState {...result} />;
    const plan = rows.find((p) => p.id === id);
    const write = can("admin.plans.write");
    return (
        <section className="@container space-y-6">
            {id && (
                <Link
                    className={linkStyle + " inline-flex items-center gap-2 text-sm"}
                    to="/admin/plans"
                >
                    <ArrowLeft size={16} aria-hidden="true" />
                    {t("billing.plans")}
                </Link>
            )}
            {id && !plan ? (
                <p role="alert">{t("billing.missing")}</p>
            ) : (
                <CatalogHeader
                    title={plan?.name ?? t("billing.plans")}
                    badge={plan && <PlanStatus status={plan.status} />}
                    description={
                        plan ? (
                            <>
                                <code className="mr-3 rounded bg-muted px-1.5 py-0.5 text-xs">
                                    {plan.code}
                                </code>
                                {plan.description}
                            </>
                        ) : (
                            t("billing.planHelp")
                        )
                    }
                    refresh={refresh}
                    action={
                        write && (
                            <Button className="min-h-10 px-4" onClick={() => setEditing(true)}>
                                {plan ? (
                                    <Pencil size={15} aria-hidden="true" />
                                ) : (
                                    <Plus size={17} aria-hidden="true" />
                                )}
                                {t(plan ? "billing.editPlan" : "billing.createPlan")}
                            </Button>
                        )
                    }
                />
            )}
            {plan && <PlanDetails plan={plan} refresh={refresh} />}
            {!id && <PlanList rows={rows} />}
            {editing && write && (
                <CatalogEditor
                    kind="plan"
                    plan={plan}
                    refresh={refresh}
                    close={() => setEditing(false)}
                />
            )}
        </section>
    );
}

function PlanList({ rows }: { rows: Plan[] }) {
    const { t } = useI18n();
    const [search, setSearch] = useState("");
    const [status, setStatus] = useState<Plan["status"] | "">("");
    const query = search.trim().toLowerCase();
    const filtered = rows.filter(
        (p) =>
            (!status || p.status === status) &&
            [p.name, p.code, p.description].some((v) => v?.toLowerCase().includes(query)),
    );
    if (!rows.length) return <EmptyCatalog message={t("billing.noPlans")} />;
    return (
        <>
            <div className="flex flex-col justify-between gap-3 @xl:flex-row @xl:items-center">
                <CatalogSearch
                    label={t("billing.searchPlans")}
                    value={search}
                    onChange={setSearch}
                />
                <div
                    role="group"
                    aria-label={t("admin.status")}
                    className="flex rounded-lg bg-muted p-1 text-xs font-medium @sm:text-sm"
                >
                    {(["", "PUBLISHED", "DRAFT"] as const).map((value) => (
                        <button
                            key={value}
                            type="button"
                            aria-pressed={status === value}
                            onClick={() => setStatus(value)}
                            className={cn(
                                "flex min-h-8 flex-1 items-center justify-center gap-1.5 rounded-md px-2 @sm:px-3 @xl:flex-none",
                                status === value
                                    ? "bg-card shadow-sm"
                                    : "text-muted-foreground hover:text-foreground",
                            )}
                        >
                            {t(
                                value === ""
                                    ? "list.all"
                                    : value === "DRAFT"
                                      ? "billing.draft"
                                      : "billing.published",
                            )}
                            <span className="hidden text-xs text-muted-foreground tabular-nums @sm:inline">
                                {value
                                    ? rows.filter((p) => p.status === value).length
                                    : rows.length}
                            </span>
                        </button>
                    ))}
                </div>
            </div>
            {filtered.length ? (
                <div className="grid gap-4 @xl:grid-cols-2 @4xl:grid-cols-3">
                    {filtered.map((p) => (
                        <PlanCard key={p.id} plan={p} />
                    ))}
                </div>
            ) : (
                <EmptyCatalog
                    message={t("admin.nothingFound")}
                    reset={() => {
                        setStatus("");
                        setSearch("");
                    }}
                />
            )}
        </>
    );
}

function DefinitionIcon({ name }: { name: string }) {
    const Icon =
        name === "max_cards"
            ? CreditCard
            : name === "max_members"
              ? Users
              : name === "max_wallets"
                ? Wallet
                : SlidersHorizontal;
    return (
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-leaf/10 text-brand-leaf">
            <Icon size={17} aria-hidden="true" />
        </span>
    );
}

export function Definitions({ refresh }: Refresh) {
    const { can } = useAdminAccess();
    const { t } = useI18n();
    const result = useAdminRead<Definition[]>("/admin/entitlements");
    const [editor, setEditor] = useState<Definition | "new">();
    const rows = result.currentData;
    if (!rows) return <ReadState {...result} />;
    const write = can("admin.entitlements.write");
    return (
        <section className="@container space-y-6">
            <CatalogHeader
                title={t("billing.definitions")}
                description={t("billing.entitlementHelp")}
                refresh={refresh}
                action={
                    write && (
                        <Button className="min-h-10 px-4" onClick={() => setEditor("new")}>
                            <Plus size={17} aria-hidden="true" />
                            {t("billing.createDefinition")}
                        </Button>
                    )
                }
            />
            <DefinitionList rows={rows} onEdit={write ? setEditor : undefined} />
            {write && editor && (
                <CatalogEditor
                    kind="definition"
                    definition={editor === "new" ? undefined : editor}
                    refresh={refresh}
                    close={() => setEditor(undefined)}
                />
            )}
        </section>
    );
}

function DefinitionList({
    rows,
    onEdit,
}: {
    rows: Definition[];
    onEdit?: (definition: Definition) => void;
}) {
    const { can } = useAdminAccess();
    const { t } = useI18n();
    const [history, setHistory] = useState<string>();
    const [search, setSearch] = useState("");
    const [category, setCategory] = useState("");
    const audit = can("admin.actions.read");
    const categories = [...new Set(rows.map((d) => d.type))].sort();
    const query = search.trim().toLowerCase();
    const filtered = rows.filter(
        (d) =>
            (!category || category === d.type) &&
            [d.key, d.type, d.description].some((v) => v?.toLowerCase().includes(query)),
    );
    const columns = cn(
        "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 px-4 @3xl:px-5",
        onEdit || audit
            ? "@3xl:grid-cols-[1.3fr_0.7fr_2fr_5rem]"
            : "@3xl:grid-cols-[1.3fr_0.7fr_2fr]",
    );
    const iconButton =
        "grid size-9 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground aria-expanded:bg-accent aria-expanded:text-brand-leaf";
    if (!rows.length) return <EmptyCatalog message={t("billing.noDefinitions")} />;
    return (
        <>
            <div className="flex flex-col justify-between gap-3 @xl:flex-row">
                <CatalogSearch
                    label={t("billing.searchDefinitions")}
                    value={search}
                    onChange={setSearch}
                />
                <select
                    className={cn(listFieldClass, "min-h-10 bg-card @xl:max-w-52")}
                    value={category}
                    aria-label={t("billing.type")}
                    onChange={(e) => setCategory(e.target.value)}
                >
                    <option value="">{t("billing.allCategories")}</option>
                    {categories.map((type) => (
                        <option key={type}>{type}</option>
                    ))}
                </select>
            </div>
            {filtered.length ? (
                <div className="overflow-hidden rounded-xl border bg-card shadow-xs">
                    <div
                        className={cn(
                            columns,
                            "hidden bg-muted/60 py-3 text-xs font-semibold text-muted-foreground @3xl:grid",
                        )}
                    >
                        <span>{t("billing.key")}</span>
                        <span>{t("billing.type")}</span>
                        <span>{t("billing.description")}</span>
                        {(onEdit || audit) && (
                            <span className="text-right">{t("common.actions")}</span>
                        )}
                    </div>
                    <ul className="divide-y @3xl:border-t">
                        {filtered.map((d) => (
                            <li key={d.id} className="text-sm wrap-anywhere">
                                <div className={cn(columns, "py-4 hover:bg-muted/30")}>
                                    <div className="flex items-center gap-3">
                                        <DefinitionIcon name={d.key} />
                                        <code className="text-[13px] font-semibold">{d.key}</code>
                                    </div>
                                    <span className="col-start-1 w-fit max-w-full rounded-md bg-muted px-2 py-1 text-xs font-medium @3xl:col-start-auto">
                                        {d.type}
                                    </span>
                                    <p className="col-span-2 whitespace-pre-line text-muted-foreground @3xl:col-span-1">
                                        {d.description || "—"}
                                    </p>
                                    {(onEdit || audit) && (
                                        <div className="col-start-2 row-span-2 row-start-1 flex justify-end gap-1 @3xl:col-start-auto @3xl:row-auto">
                                            {audit && (
                                                <button
                                                    className={iconButton}
                                                    title={t("admin.history")}
                                                    aria-label={t("admin.history") + " · " + d.key}
                                                    aria-expanded={history === d.id}
                                                    onClick={() =>
                                                        setHistory(
                                                            history === d.id ? undefined : d.id,
                                                        )
                                                    }
                                                >
                                                    <History size={17} aria-hidden="true" />
                                                </button>
                                            )}
                                            {onEdit && (
                                                <button
                                                    className={iconButton}
                                                    title={t("billing.editDefinition")}
                                                    aria-label={
                                                        t("billing.editDefinition") + " · " + d.key
                                                    }
                                                    onClick={() => onEdit(d)}
                                                >
                                                    <Pencil size={16} aria-hidden="true" />
                                                </button>
                                            )}
                                        </div>
                                    )}
                                </div>
                                {audit && history === d.id && (
                                    <div className="bg-muted/40 p-5">
                                        <ActionHistory id={d.id} />
                                    </div>
                                )}
                            </li>
                        ))}
                    </ul>
                </div>
            ) : (
                <EmptyCatalog
                    message={t("admin.nothingFound")}
                    reset={() => {
                        setCategory("");
                        setSearch("");
                    }}
                />
            )}
        </>
    );
}
