"use client";

import {FormEvent, useEffect, useState} from "react";
import {setCookie} from "cookies-next/client";
import {RiLockPasswordLine} from "react-icons/ri";
import MainStringInput from "@/components/MainStringInput";
import {NativeButton} from "@/components/ui/NativeButton";
import {useUser} from "@/hooks/useUser";
import {getApiUrl} from "@/lib/core";
import {encrypt} from "@/lib/crypto";
import {errorToast, okToast} from "@/lib/client";
import type {UserObj} from "@/types/user";

const MIN_PASSWORD_LENGTH = 5;

async function refreshLoginCookie() {
    const response = await fetch(getApiUrl() + "/v1/auth/me", {credentials: "include", cache: "no-store"});
    const data = await response.json().catch(() => null);
    if (!response.ok || !data || data.error) return;
    const token = await encrypt(JSON.stringify(data.message as UserObj));
    setCookie("auth_token", token, {
        path: "/",
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 60 * 60 * 24 * 7,
    });
}

export default function RequiredPasswordChange() {
    const {user, loadingUser} = useUser();
    const [password, setPassword] = useState("");
    const [confirmation, setConfirmation] = useState("");
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        if (loadingUser) return;
        if (!user) window.location.replace("/login");
        // The login cookie may still carry an old requirement, so refresh it before leaving.
        else if (!user.passwordChangeRequired) void refreshLoginCookie().finally(() => window.location.replace("/home/dashboard"));
    }, [user, loadingUser]);

    const tooShort = password.length > 0 && password.length < MIN_PASSWORD_LENGTH;
    const mismatch = confirmation.length > 0 && password !== confirmation;
    const canSubmit = password.length >= MIN_PASSWORD_LENGTH && password === confirmation && !busy;

    const submit = async (event: FormEvent) => {
        event.preventDefault();
        if (!canSubmit) return;
        setBusy(true);
        try {
            const response = await fetch(getApiUrl() + "/v1/user/me/password/required", {
                method: "PUT",
                credentials: "include",
                headers: {"Content-Type": "application/json"},
                body: JSON.stringify({newPassword: password}),
            });
            const data = await response.json().catch(() => null);
            if (!response.ok || data?.error) {
                errorToast(data?.message || "Could not change password");
                return;
            }
            await refreshLoginCookie();
            okToast("Password changed successfully");
            window.location.assign("/home/dashboard");
        } catch {
            errorToast("Could not change password");
        } finally {
            setBusy(false);
        }
    };

    if (loadingUser || !user?.passwordChangeRequired) return null;

    return (
        <main className="flex min-h-screen items-center justify-center p-4">
            <form onSubmit={submit} className="w-full max-w-sm rounded-2xl border border-zinc-700 bg-[#101014] p-6 shadow-2xl">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-blue-500/10 text-xl text-blue-400">
                    <RiLockPasswordLine aria-hidden="true" />
                </div>
                <h1 className="mt-4 text-center text-xl font-semibold">Set a new password</h1>
                <p className="mt-1 text-center text-sm text-zinc-500">
                    An administrator requires you to change the password for <span className="text-zinc-300">{user.username}</span> before you continue.
                </p>
                <MainStringInput
                    autoFocus
                    type="password"
                    value={password}
                    onChange={setPassword}
                    placeholder="New password"
                    autoComplete="new-password"
                    className="mt-5 w-full rounded-lg border-zinc-700 bg-black/30"
                    inputClassName="px-4 py-3 text-sm"
                    disabled={busy}
                />
                <MainStringInput
                    type="password"
                    value={confirmation}
                    onChange={setConfirmation}
                    placeholder="Confirm new password"
                    autoComplete="new-password"
                    className="mt-3 w-full rounded-lg border-zinc-700 bg-black/30"
                    inputClassName="px-4 py-3 text-sm"
                    disabled={busy}
                />
                <p className="mt-2 min-h-4 text-xs text-red-400" aria-live="polite">
                    {tooShort ? `Use at least ${MIN_PASSWORD_LENGTH} characters.` : mismatch ? "Passwords don't match." : ""}
                </p>
                <NativeButton
                    variant="primary"
                    type="submit"
                    disabled={!canSubmit}
                    className="mt-2 w-full rounded-lg bg-blue-600 py-3 text-sm font-semibold hover:bg-blue-500 disabled:opacity-40"
                >
                    {busy ? "Saving…" : "Change password"}
                </NativeButton>
                <NativeButton
                    type="button"
                    onClick={() => window.location.assign("/logout")}
                    className="mt-3 w-full py-2 text-xs text-zinc-500 hover:text-zinc-300"
                >
                    Log out
                </NativeButton>
            </form>
        </main>
    );
}
