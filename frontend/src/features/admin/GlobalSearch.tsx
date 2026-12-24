import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Search, X } from "lucide-react";
import { useI18n } from "@/shared/i18n/useI18n";
import { Dialog } from "@/shared/ui/dialog";
import { listFieldClass } from "@/shared/ui/server-list";
import { useAdminAccess, useAdminRead } from "./access";
import { ReadState } from "./company";

const sections = {
    MEMBER: "members",
    INVITATION: "invitations",
    SUBSCRIPTION: "subscriptions",
    INVOICE: "invoices",
};
type Hit = {
    type: "USER" | "ACCOUNT" | keyof typeof sections;
    id: string;
    accountId: string | null;
    label: string | null;
    email: string | null;
};

function destination(hit: Hit) {
    if (hit.type === "USER") return "/admin/users/" + hit.id;
    if (hit.type === "ACCOUNT") return "/admin/companies/" + hit.id;
    return `/admin/companies/${hit.accountId}/${sections[hit.type]}/${hit.id}`;
}

function Results({ term, close }: { term: string; close: () => void }) {
    const { t } = useI18n();
    const result = useAdminRead<Hit[]>("/admin/search", term);
    const hits = result.currentData;
    if (!hits) return <ReadState {...result} />;
    if (!hits.length)
        return (
            <p role="status" className="text-sm text-muted-foreground">
                {t("admin.nothingFound")}
            </p>
        );
    const labels = {
        USER: t("admin.USER"),
        ACCOUNT: t("audit.resource.ACCOUNT"),
        MEMBER: t("audit.resource.MEMBER"),
        INVITATION: t("audit.resource.INVITATION"),
        SUBSCRIPTION: t("audit.resource.SUBSCRIPTION"),
        INVOICE: t("admin.invoice"),
    };
    return (
        <ul className="divide-y divide-border">
            {hits.map((hit) => (
                <li key={hit.type + hit.id}>
                    <Link
                        to={destination(hit)}
                        onClick={close}
                        className="grid gap-1 rounded-md p-3 text-sm wrap-anywhere hover:bg-accent focus-visible:outline-ring"
                    >
                        <span className="text-xs font-medium text-brand-leaf">
                            {labels[hit.type]}
                        </span>
                        {hit.label && <span className="font-semibold">{hit.label}</span>}
                        {hit.email && <span>{hit.email}</span>}
                        <span className="text-xs text-muted-foreground">{hit.id}</span>
                    </Link>
                </li>
            ))}
        </ul>
    );
}

function SearchDialog({ close }: { close: () => void }) {
    const { t } = useI18n();
    const [value, setValue] = useState("");
    const [query, setQuery] = useState("");
    const term = value.trim();
    useEffect(() => {
        const timer = window.setTimeout(() => setQuery(term), 300);
        return () => window.clearTimeout(timer);
    }, [term]);
    return (
        <Dialog title={t("admin.globalSearch")} description={t("admin.globalHint")} onClose={close}>
            <div className="mt-4 space-y-3">
                <input
                    type="search"
                    autoComplete="off"
                    maxLength={320}
                    className={listFieldClass}
                    aria-label={t("admin.globalSearch")}
                    placeholder={t("admin.searchInput")}
                    value={value}
                    onChange={(event) => setValue(event.target.value)}
                />
                {query === term && query.length >= 2 && <Results term={query} close={close} />}
            </div>
            <button
                type="button"
                className="absolute top-4 right-4 rounded-md p-2 hover:bg-muted"
                aria-label={t("admin.closeSearch")}
                onClick={close}
            >
                <X size={16} />
            </button>
        </Dialog>
    );
}

export default function GlobalSearch() {
    const { t } = useI18n();
    const { can } = useAdminAccess();
    const [open, setOpen] = useState(false);
    useEffect(() => {
        function shortcut(e: KeyboardEvent) {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
                e.preventDefault();
                setOpen(true);
            }
        }
        window.addEventListener("keydown", shortcut);
        return () => window.removeEventListener("keydown", shortcut);
    }, []);
    const permissions = [
        can("admin.users.read"),
        can("admin.companies.read"),
        can("admin.members.read"),
        can("admin.subscriptions.read"),
        can("admin.invoices.read"),
    ];
    return (
        <>
            <button
                type="button"
                aria-label={t("admin.globalSearch")}
                aria-keyshortcuts="Control+k Meta+k"
                className="inline-flex items-center justify-center gap-2 rounded-md border border-border bg-card text-sm text-muted-foreground hover:bg-accent max-sm:size-9 sm:px-3 sm:py-2"
                onClick={() => setOpen(true)}
            >
                <Search size={16} aria-hidden="true" />
                <span className="hidden sm:inline">{t("admin.globalSearch")}</span>
                <kbd className="ml-3 hidden rounded border border-border px-1 text-xs lg:inline">
                    ⌘/Ctrl K
                </kbd>
            </button>
            {open && <SearchDialog key={permissions.join()} close={() => setOpen(false)} />}
        </>
    );
}
