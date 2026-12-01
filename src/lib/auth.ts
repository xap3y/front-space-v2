'use client';

import {deleteCookie, getCookie} from "cookies-next/client";
import type {TrUserObj, UserObj} from "@/types/user";
import {getApiUrl} from "@/lib/core";
import {deleteVerifyToken} from "@/lib/client";

type AuthRequest<T> = {
    session: string;
    promise: Promise<T | null>;
};

let userRequest: AuthRequest<UserObj> | null = null;
let trUserRequest: AuthRequest<TrUserObj> | null = null;

// Last confirmed user, reused across navigations so pages render without waiting for /v1/auth/me.
let cachedUser: {session: string; user: UserObj} | null = null;
const userListeners = new Set<(user: UserObj | null) => void>();

class AuthRejected extends Error {}

function currentSession() {
    return JSON.stringify([getCookie("auth_token"), getCookie("session_token")]);
}

function setCachedUser(session: string, user: UserObj | null) {
    const previous = cachedUser?.session === session ? cachedUser.user : null;
    // Keep the same object when nothing changed, so effects depending on `user` do not rerun.
    if (user && previous && JSON.stringify(user) === JSON.stringify(previous)) return;
    cachedUser = user ? {session, user} : null;
    userListeners.forEach((listener) => listener(user));
}

/** Cached user for the current session, or undefined when it has not been loaded yet. */
export function peekUser(): UserObj | undefined {
    if (typeof window === "undefined") return undefined;
    return cachedUser?.session === currentSession() ? cachedUser.user : undefined;
}

export function subscribeUser(listener: (user: UserObj | null) => void) {
    userListeners.add(listener);
    return () => { userListeners.delete(listener); };
}

export function updateCachedUser(update: (user: UserObj) => UserObj) {
    if (cachedUser) setCachedUser(cachedUser.session, update(cachedUser.user));
}

async function fetchAuthUser<T>(path: string, rejectOnAuthFailure = false): Promise<T | null> {
    let response: Response;

    try {
        response = await fetch(getApiUrl() + path, {
            method: "GET",
            headers: {
                Accept: "application/json",
            },
            credentials: "include",
            cache: "no-store",
        });
    } catch (error) {
        console.error("Failed to fetch authenticated user:", error);
        return null;
    }

    if (!response.ok) {
        if (rejectOnAuthFailure && (response.status === 401 || response.status === 403)) throw new AuthRejected();
        return null;
    }

    const data = await response.json();
    if (data.error && rejectOnAuthFailure) throw new AuthRejected();
    return data.error ? null : data.message as T;
}

export function getUser(): Promise<UserObj | null> {
    const session = currentSession();

    if (userRequest?.session === session) {
        return userRequest.promise;
    }

    // Share only pending requests. Later mounts still validate the current session.
    const request: AuthRequest<UserObj> = {
        session,
        promise: fetchAuthUser<UserObj>("/v1/auth/me", true).then(
            (user) => {
                if (user) setCachedUser(session, user);
                // Null here means network or server failure: keep the last known user.
                // Returning the cached object also keeps an unchanged user's identity stable.
                return cachedUser?.session === session ? cachedUser.user : user;
            },
            (error) => {
                if (!(error instanceof AuthRejected)) throw error;
                setCachedUser(session, null);
                return null;
            },
        ).finally(() => {
            if (userRequest === request) {
                userRequest = null;
            }
        }),
    };

    userRequest = request;
    return request.promise;
}

export function getTrUser(): Promise<TrUserObj | null> {
    const session = String(getCookie("tr_token") ?? "");

    if (trUserRequest?.session === session) {
        return trUserRequest.promise;
    }

    const request: AuthRequest<TrUserObj> = {
        session,
        promise: fetchAuthUser<TrUserObj>("/v1/auth/tr/me").finally(() => {
            if (trUserRequest === request) {
                trUserRequest = null;
            }
        }),
    };

    trUserRequest = request;
    return request.promise;
}

export function logout() {
    userRequest = null;
    cachedUser = null;
    trUserRequest = null;
    deleteCookie("auth_token");
    deleteCookie("session_token");
    deleteCookie("tr_token");
    deleteVerifyToken();
}

export function logoutTr() {
    trUserRequest = null;
    deleteCookie("tr_token");
}
