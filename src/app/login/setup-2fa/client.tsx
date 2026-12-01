"use client";

import {FormEvent, useEffect, useRef, useState} from "react";
import {FaCopy, FaDownload, FaKey, FaShieldHalved} from "react-icons/fa6";
import MainStringInput from "@/components/MainStringInput";
import {NativeButton} from "@/components/ui/NativeButton";
import {useUser} from "@/hooks/useUser";
import {getApiUrl} from "@/lib/core";
import {errorToast, okToast} from "@/lib/client";
import {refreshLoginCookie} from "@/lib/loginCookie";
import {pendingSecurityPath} from "@/lib/securitySetup";

type Setup = {secret: string; otpauthUri: string};

async function twoFactorRequest<T>(path: string, body?: unknown): Promise<T> {
    const response = await fetch(getApiUrl() + path, {
        method: "POST",
        credentials: "include",
        headers: body ? {"Content-Type": "application/json"} : undefined,
        body: body ? JSON.stringify(body) : undefined,
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data || data.error) throw new Error(data?.message || "Two-factor request failed");
    return data.message as T;
}

async function continueToApp() {
    const refreshed = await refreshLoginCookie();
    window.location.assign(pendingSecurityPath(refreshed) ?? "/home/dashboard");
}

export default function RequiredTwoFactorSetup() {
    const {user, loadingUser} = useUser();
    const [setup, setSetup] = useState<Setup | null>(null);
    const [qr, setQr] = useState("");
    const [code, setCode] = useState("");
    const [busy, setBusy] = useState(false);
    const [loadError, setLoadError] = useState("");
    const [backupCodes, setBackupCodes] = useState<string[]>([]);
    const started = useRef(false);

    const required = Boolean(user?.twoFactorSetupRequired && !user.passwordChangeRequired);

    const begin = async () => {
        setBusy(true);
        setLoadError("");
        try {
            const [{default: QRCode}, data] = await Promise.all([
                import("qrcode"),
                twoFactorRequest<Setup>("/v1/user/me/2fa/setup"),
            ]);
            setQr(await QRCode.toDataURL(data.otpauthUri, {width: 240, margin: 2, color: {dark: "#09090b", light: "#ffffff"}}));
            setSetup(data);
            setCode("");
        } catch (error) {
            setLoadError(error instanceof Error ? error.message : "Could not start 2FA setup");
        } finally {
            setBusy(false);
        }
    };

    useEffect(() => {
        if (loadingUser) return;
        if (!user) {
            window.location.replace("/login");
            return;
        }
        if (!required) {
            // The cookie may still hold an old requirement, so refresh it before leaving.
            void refreshLoginCookie().finally(() => window.location.replace(pendingSecurityPath(user) ?? "/home/dashboard"));
            return;
        }
        if (!started.current) {
            started.current = true;
            void begin();
        }
    }, [user, loadingUser, required]);

    const confirm = async (event: FormEvent) => {
        event.preventDefault();
        if (!/^\d{6}$/.test(code) || busy) return;
        setBusy(true);
        try {
            const result = await twoFactorRequest<{backupCodes: string[]}>("/v1/user/me/2fa/confirm", {code});
            setBackupCodes(result.backupCodes);
            setSetup(null);
            okToast("Two-factor authentication enabled");
        } catch (error) {
            errorToast(error instanceof Error ? error.message : "Invalid authentication code");
        } finally {
            setBusy(false);
        }
    };

    const downloadCodes = () => {
        const text = `Space two-factor authentication backup codes\nGenerated: ${new Date().toLocaleString()}\n\n${backupCodes.join("\n")}\n\nEach code can be used once. Store these codes securely.`;
        const url = URL.createObjectURL(new Blob([text], {type: "text/plain"}));
        const link = document.createElement("a");
        link.href = url;
        link.download = "space-2fa-backup-codes.txt";
        link.click();
        URL.revokeObjectURL(url);
    };

    if (loadingUser || (!required && backupCodes.length === 0)) return null;

    return (
        <main className="flex min-h-screen items-center justify-center p-4">
            <div className="w-full max-w-md rounded-2xl border border-zinc-700 bg-[#101014] p-6 shadow-2xl">
                {backupCodes.length > 0 ? (
                    <>
                        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-amber-500/10 text-xl text-amber-400">
                            <FaKey aria-hidden="true" />
                        </div>
                        <h1 className="mt-4 text-center text-xl font-semibold">Save your backup codes</h1>
                        <p className="mt-1 text-center text-sm text-zinc-500">
                            Use one of these if you lose access to your authenticator app. They won&apos;t be shown again.
                        </p>
                        <div className="my-5 grid grid-cols-2 gap-2 rounded-xl bg-black/30 p-4 font-mono text-sm">
                            {backupCodes.map(backupCode => <span key={backupCode}>{backupCode}</span>)}
                        </div>
                        <NativeButton type="button" onClick={downloadCodes} className="flex w-full items-center justify-center gap-2 rounded-lg border border-zinc-700 py-2.5 text-sm text-zinc-200 hover:bg-white/[.04]">
                            <FaDownload aria-hidden="true" /> Download .txt
                        </NativeButton>
                        <NativeButton variant="primary" type="button" onClick={() => void continueToApp()} className="mt-3 w-full rounded-lg bg-blue-600 py-3 text-sm font-semibold hover:bg-blue-500">
                            I saved them, continue
                        </NativeButton>
                    </>
                ) : (
                    <form onSubmit={confirm}>
                        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-blue-500/10 text-xl text-blue-400">
                            <FaShieldHalved aria-hidden="true" />
                        </div>
                        <h1 className="mt-4 text-center text-xl font-semibold">Set up two-factor authentication</h1>
                        <p className="mt-1 text-center text-sm text-zinc-500">
                            An administrator requires two-factor authentication for <span className="text-zinc-300">{user?.username}</span> before you continue.
                            Scan the QR code with an authenticator app, then enter the 6-digit code.
                        </p>
                        {loadError ? (
                            <div className="mt-5 rounded-lg border border-red-500/25 bg-red-500/[.07] p-3 text-sm text-red-300">
                                {loadError}
                                <NativeButton type="button" onClick={() => void begin()} disabled={busy} className="mt-2 block text-xs font-semibold text-red-200 underline">
                                    Try again
                                </NativeButton>
                            </div>
                        ) : !setup ? (
                            <div className="mx-auto mt-5 h-52 w-52 animate-pulse rounded-xl bg-white/[.06]" aria-label="Loading QR code" />
                        ) : (
                            <>
                                {qr && <img src={qr} alt="Authenticator QR code" className="mx-auto mt-5 h-52 w-52 rounded-xl bg-white p-2" />}
                                <p className="mb-1 mt-4 text-xs text-zinc-500">Can&apos;t scan it? Enter this key manually:</p>
                                <NativeButton
                                    type="button"
                                    onClick={() => { void navigator.clipboard.writeText(setup.secret); okToast("Key copied"); }}
                                    className="flex w-full items-center justify-between gap-3 rounded-lg border border-zinc-700 px-3 py-2 text-left font-mono text-sm tracking-wider hover:bg-white/[.04]"
                                >
                                    <span className="break-all">{setup.secret}</span>
                                    <FaCopy aria-hidden="true" className="shrink-0 text-zinc-500" />
                                </NativeButton>
                                <MainStringInput
                                    autoFocus
                                    value={code}
                                    onChange={(value) => setCode(value.replace(/\D/g, "").slice(0, 6))}
                                    inputMode="numeric"
                                    autoComplete="one-time-code"
                                    placeholder="000000"
                                    disabled={busy}
                                    className="mt-4 w-full rounded-lg border-zinc-700 bg-black/30"
                                    inputClassName="px-4 py-3 text-center font-mono text-xl tracking-[.5em]"
                                />
                                <NativeButton variant="primary" type="submit" disabled={busy || code.length !== 6} className="mt-3 w-full rounded-lg bg-blue-600 py-3 text-sm font-semibold hover:bg-blue-500 disabled:opacity-40">
                                    {busy ? "Verifying…" : "Verify and enable"}
                                </NativeButton>
                            </>
                        )}
                        <NativeButton type="button" onClick={() => window.location.assign("/logout")} className="mt-3 w-full py-2 text-xs text-zinc-500 hover:text-zinc-300">
                            Log out
                        </NativeButton>
                    </form>
                )}
            </div>
        </main>
    );
}
