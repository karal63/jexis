import { z } from "zod";

export const stepUpPrompt = z.object({
    code: z.literal("STEP_UP_REQUIRED"),
    challengeId: z.string(),
    passwordRequired: z.boolean(),
    purpose: z.enum([
        "ADMIN_ACTION",
        "CREATE_USER",
        "CHANGE_PASSWORD",
        "DELETE_ACCOUNT",
        "REVEAL_CARD",
        "CHANGE_LIMITS",
        "MANAGE_BANK",
        "CHANGE_PAYOUT_BANK",
        "WITHDRAW",
    ]),
});

export type StepUpPrompt = z.infer<typeof stepUpPrompt>;
type PromptHandler = (prompt: StepUpPrompt, signal: AbortSignal) => Promise<string | null>;

// Keep one pending interaction per store. Proofs never enter Redux or persisted state.
export const stepUpHandlers = new WeakMap<object, PromptHandler>();
