"use client";

import {issueLoginCookie} from "@/lib/authCookie";
import type {UserObj} from "@/types/user";

/** Reloads the current user and rewrites the auth_token cookie so the proxy sees fresh flags. */
export async function refreshLoginCookie(): Promise<UserObj | null> {
    return issueLoginCookie();
}
