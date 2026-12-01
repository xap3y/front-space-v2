"use client";

import {setCookie} from "cookies-next/client";
import {getApiUrl} from "@/lib/core";
import {encrypt} from "@/lib/crypto";
import type {UserObj} from "@/types/user";

/** Reloads the current user and rewrites the auth_token cookie so the proxy sees fresh flags. */
export async function refreshLoginCookie(): Promise<UserObj | null> {
    const response = await fetch(getApiUrl() + "/v1/auth/me", {credentials: "include", cache: "no-store"});
    const data = await response.json().catch(() => null);
    if (!response.ok || !data || data.error) return null;
    const user = data.message as UserObj;
    setCookie("auth_token", await encrypt(JSON.stringify(user)), {
        path: "/",
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 60 * 60 * 24 * 7,
    });
    return user;
}
