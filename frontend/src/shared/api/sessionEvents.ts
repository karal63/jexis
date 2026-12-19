import { createAction } from "@reduxjs/toolkit";
export const sessionEnded = createAction("session/ended");

export const SESSION_CHANNEL = "jexis-session";

let lastInteraction = Date.now();

export function watchActivity() {
    const events = ["focus", "pointerdown", "keydown", "scroll"];
    const markActive = () => {
        lastInteraction = Date.now();
    };
    events.forEach((event) => window.addEventListener(event, markActive, true));
    return () => events.forEach((event) => window.removeEventListener(event, markActive, true));
}

export function isBackgroundRequest() {
    return (
        typeof document !== "undefined" &&
        (document.hidden || Date.now() - lastInteraction > 60_000)
    );
}
