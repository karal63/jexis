import { ArrowLeft } from "lucide-react";
import { useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { useAppSelector } from "@/app/hooks";
import { useAccountQuery } from "@/features/accounts";
import { CreateCardholderForm } from "@/features/cardholders/CreateCardholderForm";
import { cardholdersDirectory } from "@/features/cardholders/cardholderLabels";
import { useCreateCardholderInvitationMutation } from "@/features/cardholders/cardholdersApi";
import { useAccountMembersQuery, type Member } from "@/features/members/membersApi";
import { getApiError } from "@/shared/api/apiError";
import { useI18n } from "@/shared/i18n/useI18n";
import { useNotify } from "@/shared/lib/notifications";
import { useServerList, type ListColumn } from "@/shared/lib/useServerList";
import { Button } from "@/shared/ui/button";
import { FormField } from "@/shared/ui/form-field";
import { ServerList } from "@/shared/ui/server-list";

function CardholderSetupLink({ accountId, userId }: { accountId: string; userId: string }) {
    const { t } = useI18n();
    const [createInvitation, { data, isLoading, error }] = useCreateCardholderInvitationMutation();
    const [copied, setCopied] = useState(false);
    const url = data
        ? `${window.location.origin}/app/accounts/${accountId}/cardholder-setup#${data.token}`
        : undefined;

    return (
        <section className="max-w-3xl space-y-3 rounded-lg border bg-card p-5">
            <p className="text-sm text-muted-foreground">{t("cardholders.setupLinkDescription")}</p>
            {url ? (
                <>
                    <FormField
                        label={t("cardholders.setupLink")}
                        value={url}
                        readOnly
                        onFocus={(event) => event.target.select()}
                    />
                    <Button
                        variant="secondary"
                        onClick={async () => {
                            try {
                                await navigator.clipboard.writeText(url);
                                setCopied(true);
                            } catch {
                                setCopied(false);
                            }
                        }}
                    >
                        {t("cardholders.copySetupLink")}
                    </Button>
                    {copied && <span role="status"> {t("cardholders.setupLinkCopied")}</span>}
                </>
            ) : (
                <Button
                    disabled={isLoading}
                    onClick={() => void createInvitation({ accountId, userId })}
                >
                    {isLoading ? t("common.wait") : t("cardholders.createSetupLink")}
                </Button>
            )}
            {error && (
                <p role="alert" className="text-sm text-danger">
                    {getApiError(error, t).message}
                </p>
            )}
        </section>
    );
}

export default function CreateCardholderPage() {
    const { accountId = "" } = useParams();
    const { t } = useI18n();
    const location = useLocation();
    const navigate = useNavigate();
    const notify = useNotify();
    const directorySearch = location.state?.directorySearch;
    const directory = cardholdersDirectory(accountId, directorySearch);
    const { currentData: account } = useAccountQuery(accountId);
    const currentUserId = useAppSelector((state) => state.session.user?.id);
    const [member, setMember] = useState<Member | null>(null);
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
            {member &&
                (member.user.id === currentUserId ? (
                    <CreateCardholderForm
                        accountId={accountId}
                        userId={member.user.id}
                        country={account?.country ?? undefined}
                        cancelPath={directory}
                        onCreated={(cardholder) => {
                            notify({ tone: "success", message: t("cardholders.success.create") });
                            navigate(`${cardholdersDirectory(accountId)}/${cardholder.id}`, {
                                replace: true,
                                state: { directorySearch },
                            });
                        }}
                    />
                ) : (
                    <CardholderSetupLink
                        key={member.user.id}
                        accountId={accountId}
                        userId={member.user.id}
                    />
                ))}
        </section>
    );
}
