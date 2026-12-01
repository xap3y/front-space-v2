"use client";

import {useEffect} from "react";
import {usePathname} from "next/navigation";
import {getUser} from "@/lib/auth";
import {pendingSecurityPath} from "@/lib/securitySetup";

/** Sends the user to a required password change or 2FA setup when an admin enabled it during an existing session. */
export default function PasswordChangeGate() {
    const pathname = usePathname();

    useEffect(() => {
        let active = true;
        getUser().then((user) => {
            const pending = pendingSecurityPath(user);
            if (active && pending) window.location.replace(pending);
        }).catch(() => {});
        return () => { active = false; };
    }, [pathname]);

    return null;
}
