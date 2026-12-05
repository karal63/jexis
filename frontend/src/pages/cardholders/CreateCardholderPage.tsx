import { ArrowLeft } from "lucide-react";
import { useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { useAccountQuery } from "@/features/accounts";
import { CardholderAddressFields } from "@/features/cardholders/CardholderAddressFields";
import { readBillingAddress } from "@/features/cardholders/cardholderAddress";
import { cardholdersDirectory } from "@/features/cardholders/cardholderLabels";
import { useCreateCardholderMutation } from "@/features/cardholders/cardholdersApi";
import { useAccountMembersQuery, type Member } from "@/features/members/membersApi";
import { getApiError } from "@/shared/api/apiError";
import { useI18n } from "@/shared/i18n/useI18n";
import { useNotify } from "@/shared/lib/notifications";
import { useServerList, type ListColumn } from "@/shared/lib/useServerList";
import { Button } from "@/shared/ui/button";
import { ServerList } from "@/shared/ui/server-list";

export default function CreateCardholderPage() {
    const { accountId = "" } = useParams();
    const { t } = useI18n();
    const location = useLocation();
    const navigate = useNavigate();
    const notify = useNotify();
    const directorySearch = location.state?.directorySearch;
    const directory = cardholdersDirectory(accountId, directorySearch);
    const { currentData: account } = useAccountQuery(accountId);
    const [create, { isLoading, error }] = useCreateCardholderMutation();
    const [member, setMember] = useState<Member | null>(null);
    const [invalidAddress, setInvalidAddress] = useState(false);
    const columns: ListColumn<Member>[] = [
        {
            id: "name",
            label: t("cardholders.member"),
            sortBy: "name",
            render: (row) => (
                <label className="flex items-center gap-2.5 font-medium">
                    <input
                        type="radio"
                        name="member"
                        checked={member?.id === row.id}
                        onChange={() => setMember(row)}
                        disabled={isLoading}
                        className="accent-brand-leaf"
                    />
                    {row.effectiveDisplayName || row.user.email}
                </label>
            ),
        },
        { id: "email", label: t("common.email"), sortBy: "email", render: (row) => row.user.email },
    ];
    const list = useServerList({ columns, defaultSort: { sortBy: "name", sortDirection: "asc" } });
    const result = useAccountMembersQuery(
        { accountId, params: list.query },
        { refetchOnMountOrArgChange: true },
    );

    async function submit(form: HTMLFormElement) {
        if (!member || isLoading) return;
        const address = readBillingAddress(form);
        setInvalidAddress(!address);
        if (!address) return;

        try {
            const cardholder = await create({
                accountId,
                userId: member.user.id,
                addressLine1: address.line1,
                addressLine2: address.line2 || undefined,
                city: address.city,
                state: address.state,
                country: address.country,
                postalCode: address.postalCode,
            }).unwrap();
            notify({ tone: "success", message: t("cardholders.success.create") });
            navigate(`${cardholdersDirectory(accountId)}/${cardholder.id}`, {
                replace: true,
                state: { directorySearch },
            });
        } catch {
            // The mutation error is rendered beside the form.
        }
    }

    return (
        <section className="space-y-5">
            <Link
                to={directory}
                className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"
            >
                <ArrowLeft size={16} aria-hidden="true" />
                {t("cardholders.back")}
            </Link>
            <h1 className="font-display text-2xl font-bold tracking-tight">
                {t("cardholders.action.create")}
            </h1>
            <section className="max-w-3xl space-y-3" aria-labelledby="cardholder-member">
                <h2 id="cardholder-member" className="font-display text-lg font-semibold">
                    {t("cardholders.chooseMember")}
                </h2>
                <ServerList
                    label={t("cardholders.chooseMember")}
                    empty={t("team.empty")}
                    searchPlaceholder={t("team.search")}
                    columns={columns}
                    state={list}
                    result={result}
                />
                {member && (
                    <p role="status" className="text-sm text-muted-foreground">
                        {t("cardholders.selectedMember", { email: member.user.email })}
                    </p>
                )}
            </section>
            <form
                className="max-w-3xl space-y-4 rounded-lg border bg-card p-5"
                onSubmit={(event) => {
                    event.preventDefault();
                    void submit(event.currentTarget);
                }}
            >
                <CardholderAddressFields
                    initialAddress={{ country: account?.country ?? undefined }}
                    disabled={isLoading}
                />
                {(invalidAddress || error) && (
                    <p role="alert" className="text-sm text-danger">
                        {invalidAddress
                            ? t("cardholders.invalidAddress")
                            : getApiError(error, t).message}
                    </p>
                )}
                <div className="flex flex-wrap justify-end gap-2">
                    <Button to={directory} variant="secondary">
                        {t("team.cancel")}
                    </Button>
                    <Button type="submit" disabled={!member || isLoading}>
                        {isLoading ? t("common.wait") : t("cardholders.action.create")}
                    </Button>
                </div>
            </form>
        </section>
    );
}
