import { sessionReceived } from "@/features/auth/model/sessionSlice";
import { authApi } from "@/features/auth/api/authApi";
import {
    combineReducers,
    isAnyOf,
    configureStore,
    createListenerMiddleware,
    type UnknownAction,
} from "@reduxjs/toolkit";
import { setupListeners } from "@reduxjs/toolkit/query";
import themeReducer from "@/features/theme";
import sessionReducer from "@/features/auth/model/sessionSlice";
import { baseApi } from "@/shared/api/baseApi";
import { SESSION_CHANNEL, sessionEnded } from "@/shared/api/sessionEvents";

const reducer = combineReducers({
    theme: themeReducer,
    session: sessionReducer,
    [baseApi.reducerPath]: baseApi.reducer,
});

export function createAppStore() {
    const listener = createListenerMiddleware<ReturnType<typeof reducer>>();
    listener.startListening({
        actionCreator: sessionReceived,
        effect: (action, api) => {
            api.dispatch(authApi.util.upsertQueryData("currentUser", undefined, action.payload));
        },
    });
    listener.startListening({
        matcher: isAnyOf(
            authApi.endpoints.logout.matchFulfilled,
            authApi.endpoints.logoutEverywhere.matchFulfilled,
        ),
        effect: (_action, api) => {
            api.dispatch(sessionEnded());
            if (typeof BroadcastChannel !== "undefined") {
                const channel = new BroadcastChannel(SESSION_CHANNEL);
                channel.postMessage("signed-out");
                channel.close();
            }
        },
    });
    return configureStore({
        reducer: (state: ReturnType<typeof reducer> | undefined, action: UnknownAction) => {
            // Remove every cached user resource when a session ends.
            if (state && sessionEnded.match(action))
                state = { ...state, api: baseApi.reducer(undefined, { type: "@@init" }) };
            return reducer(state, action);
        },
        middleware: (getDefaultMiddleware) =>
            getDefaultMiddleware().prepend(listener.middleware).concat(baseApi.middleware),
    });
}

export const store = createAppStore();
setupListeners(store.dispatch);
export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
