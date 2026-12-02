import Router from "./Router";
import { SessionProvider } from "./providers/SessionProvider";
import { ThemeProvider } from "./providers/ThemeProvider";
import { ErrorBoundary } from "./providers/ErrorBoundary";
import { I18nProvider } from "@/shared/i18n/I18nProvider";
import { NotificationProvider } from "@/shared/ui/NotificationProvider";
export default function App() {
    return (
        <I18nProvider>
            <ErrorBoundary>
                <ThemeProvider>
                    <SessionProvider>
                        <NotificationProvider>
                            <Router />
                        </NotificationProvider>
                    </SessionProvider>
                </ThemeProvider>
            </ErrorBoundary>
        </I18nProvider>
    );
}
