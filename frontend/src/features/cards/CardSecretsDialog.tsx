import { loadStripe } from "@stripe/stripe-js/pure";
import { useEffect, useRef, useState } from "react";
import { useStore } from "react-redux";
import { useAppDispatch } from "@/app/hooks";
import { requestOutsideCache } from "@/shared/api/baseApi";
import { useI18n } from "@/shared/i18n/useI18n";
import { Button } from "@/shared/ui/button";
import { Dialog } from "@/shared/ui/dialog";
import { cardPath, type Card } from "./cardsApi";

type IssuingStripe = NonNullable<Awaited<ReturnType<typeof loadStripe>>> & {
    // Stripe documents this Connect beta method before exposing it in the public types.
    retrieveIssuingCard?: (
        cardId: string,
        options: { ephemeralKeySecret: string; nonce: string },
    ) => Promise<{ error?: unknown } | undefined>;
};

type DisplayElement = {
    mount(container: HTMLElement): void;
    destroy(): void;
};

export function CardSecretsDialog({ card, onClose }: { card: Card; onClose: () => void }) {
    const { t } = useI18n();
    const [confirmed, setConfirmed] = useState(false);

    return (
        <Dialog
            title={t("cards.reveal")}
            description={t(
                confirmed ? "cards.revealDescription" : "cards.confirmRevealDescription",
            )}
            onClose={onClose}
        >
            {confirmed ? (
                <CardSecrets card={card} onClose={onClose} />
            ) : (
                <div className="mt-5 flex flex-wrap justify-end gap-2">
                    <Button variant="secondary" onClick={onClose}>
                        {t("team.cancel")}
                    </Button>
                    <Button onClick={() => setConfirmed(true)}>{t("cards.confirmReveal")}</Button>
                </div>
            )}
        </Dialog>
    );
}

function CardSecrets({ card, onClose }: { card: Card; onClose: () => void }) {
    const { t } = useI18n();
    const dispatch = useAppDispatch();
    const { getState } = useStore();
    const number = useRef<HTMLDivElement>(null);
    const expiry = useRef<HTMLDivElement>(null);
    const cvc = useRef<HTMLDivElement>(null);
    const [state, setState] = useState<"loading" | "ready" | "failed" | "expired">("loading");
    const [attempt, setAttempt] = useState(0);
    const publishableKey = import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY as string | undefined;
    const stripeAccount = card.cardHolder.account.connectAccountId;
    const showNumberAndCvc =
        card.type.toLowerCase() === "virtual" || !!publishableKey?.startsWith("pk_test_");

    useEffect(() => {
        if (!publishableKey) return;

        const controller = new AbortController();
        const mounted: DisplayElement[] = [];
        const path = cardPath(card.id);
        const store = { dispatch, getState };
        let expiryTimer: number | undefined;
        function stop() {
            controller.abort();
            window.clearTimeout(loadTimer);
            window.clearTimeout(expiryTimer);
            for (const element of mounted.splice(0)) element.destroy();
        }
        const startTimer = () =>
            window.setTimeout(() => {
                stop();
                setState("failed");
            }, 25_000);
        let loadTimer = startTimer();

        async function reveal(key: string) {
            try {
                const { stripeCardId } = await requestOutsideCache<{ stripeCardId: string }>(
                    { url: `${path}/display-session`, method: "POST" },
                    store,
                    controller,
                );
                if (controller.signal.aborted) return;
                const stripe: IssuingStripe | null = await loadStripe(key, {
                    stripeAccount,
                    betas: ["issuing_elements_2"],
                });
                if (controller.signal.aborted) return;
                if (!stripe?.retrieveIssuingCard) throw new Error("Issuing Elements unavailable");

                const result = await stripe.createEphemeralKeyNonce({ issuingCard: stripeCardId });
                if (controller.signal.aborted) return;
                if (!result.nonce) throw new Error("Stripe did not return a nonce");
                // The user may need to open their authenticator during this request.
                window.clearTimeout(loadTimer);
                const { ephemeralKeySecret } = await requestOutsideCache<{
                    ephemeralKeySecret: string;
                }>(
                    {
                        url: `${path}/ephemeral-key`,
                        method: "POST",
                        body: { nonce: result.nonce },
                        cache: "no-store",
                    },
                    store,
                    controller,
                );
                if (controller.signal.aborted) return;
                loadTimer = startTimer();
                expiryTimer = window.setTimeout(() => {
                    stop();
                    setState("expired");
                }, 15 * 60_000);

                const credentials = { nonce: result.nonce, ephemeralKeySecret };
                const retrieved = await stripe.retrieveIssuingCard(stripeCardId, credentials);
                if (controller.signal.aborted) return;
                if (retrieved?.error || !expiry.current)
                    throw new Error("Unable to display card details");

                const elements = stripe.elements();
                const options = {
                    issuingCard: stripeCardId,
                    ...credentials,
                    style: {
                        base: { color: getComputedStyle(expiry.current).color, fontSize: "16px" },
                    },
                };
                function ready() {
                    if (controller.signal.aborted) return;
                    window.clearTimeout(loadTimer);
                    setState("ready");
                }
                function mount(element: DisplayElement, container: HTMLDivElement) {
                    mounted.push(element);
                    element.mount(container);
                }

                mount(elements.create("issuingCardExpiryDisplay", options), expiry.current);
                if (showNumberAndCvc && number.current && cvc.current) {
                    mount(elements.create("issuingCardCvcDisplay", options), cvc.current);
                    const numberElement = elements.create("issuingCardNumberDisplay", options);
                    numberElement.on("ready", ready);
                    mount(numberElement, number.current);
                } else {
                    ready();
                }
            } catch {
                if (controller.signal.aborted) return;
                stop();
                setState("failed");
            }
        }

        void reveal(publishableKey);
        return stop;
    }, [attempt, card.id, dispatch, getState, publishableKey, showNumberAndCvc, stripeAccount]);

    const canDisplay = !!publishableKey && (state === "loading" || state === "ready");
    return (
        <>
            {canDisplay && (
                <dl className="mt-4 grid grid-cols-2 gap-3 rounded-lg border p-4 text-sm">
                    {showNumberAndCvc && (
                        <div className="col-span-2">
                            <dt className="text-muted-foreground">{t("cards.number")}</dt>
                            <dd className="mt-1 min-h-5" ref={number} />
                        </div>
                    )}
                    <div>
                        <dt className="text-muted-foreground">{t("cards.expiry")}</dt>
                        <dd className="mt-1 min-h-5" ref={expiry} />
                    </div>
                    {showNumberAndCvc && (
                        <div>
                            <dt className="text-muted-foreground">{t("cards.cvc")}</dt>
                            <dd className="mt-1 min-h-5" ref={cvc} />
                        </div>
                    )}
                </dl>
            )}
            {publishableKey && state === "loading" && (
                <p role="status" className="mt-3 text-sm text-muted-foreground">
                    {t("route.loading")}
                </p>
            )}
            {(!publishableKey || state === "failed" || state === "expired") && (
                <p role="alert" className="mt-3 text-sm text-danger">
                    {t(
                        !publishableKey
                            ? "cards.stripeUnavailable"
                            : state === "expired"
                              ? "cards.sessionExpired"
                              : "cards.revealFailed",
                    )}
                </p>
            )}
            <div className="mt-5 flex flex-wrap justify-end gap-2">
                {publishableKey && (state === "failed" || state === "expired") && (
                    <Button
                        variant="secondary"
                        onClick={() => {
                            setState("loading");
                            setAttempt((value) => value + 1);
                        }}
                    >
                        {t("accounts.retry")}
                    </Button>
                )}
                <Button autoFocus onClick={onClose}>
                    {t("cards.hide")}
                </Button>
            </div>
        </>
    );
}
