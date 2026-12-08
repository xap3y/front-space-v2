'use server';

import {cookies, headers} from "next/headers";
import {getApiUrl} from "@/lib/core";
import {encrypt} from "@/lib/crypto";
import type {UserObj} from "@/types/user";

const AUTH_COOKIE_MAX_AGE = 60 * 60 * 24 * 7;

/**
 * Loads the signed-in user from the API with the caller's own session cookie and writes the
 * encrypted auth_token cookie the proxy reads. The cookie is built here on the server from what the
 * API returns, so a visitor can't put arbitrary user data into it.
 */
export async function issueLoginCookie(): Promise<UserObj | null> {
    const cookieHeader = (await headers()).get("cookie") ?? "";
    if (!cookieHeader.includes("session_token=")) return null;

    const response = await fetch(getApiUrl() + "/v1/auth/me", {
        headers: {Cookie: cookieHeader},
        cache: "no-store",
    }).catch(() => null);
    if (!response?.ok) return null;
    const data = await response.json().catch(() => null);
    if (!data || data.error || !data.message) return null;

    const user = data.message as UserObj;
    (await cookies()).set("auth_token", await encrypt(JSON.stringify(user)), {
        path: "/",
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: AUTH_COOKIE_MAX_AGE,
    });
    return user;
}
