import "@testing-library/jest-dom/vitest";
import { afterEach, vi } from "vitest";
import { cleanup } from "@testing-library/react";
afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});
Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: (query: string) => {
        const minWidth = /^\(min-width: (\d+)px\)$/.exec(query);
        return {
            matches: minWidth !== null && window.innerWidth >= Number(minWidth[1]),
            addEventListener() {},
            removeEventListener() {},
        };
    },
});

// jsdom has no layout engine. The OTP input observes its height for caret positioning.
if (!globalThis.ResizeObserver) {
    globalThis.ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
    };
}
