import { useStore } from "react-redux";
import { useEffect, useRef } from "react";
import { requestOutsideCache } from "@/shared/api/baseApi";
import { useAppDispatch } from "@/app/hooks";

export type Setup = { secret: string; uri: string; challengeId: string };
export type RecoveryCodes = { codes: string[] };

export function useTwoFactorRequest() {
    const dispatch = useAppDispatch();
    const { getState } = useStore();
    const pending = useRef<AbortController | null>(null);
    useEffect(() => () => pending.current?.abort(), []);
    return async function post<T>(path: string, body: Record<string, string>) {
        const controller = new AbortController();
        pending.current = controller;
        return requestOutsideCache<T>(
            {
                url: path === "verify" ? "/auth/2fa/verify" : "/me/2fa/" + path,
                method: "POST",
                headers: { "X-Jexis-Action": "two-factor" },
                cache: "no-store",
                body,
            },
            { dispatch, getState },
            controller,
        );
    };
}

export function credentials(form: HTMLFormElement) {
    const data = new FormData(form);
    return {
        password: String(data.get("password") ?? ""),
        code: String(data.get("code") ?? "").trim(),
    };
}
