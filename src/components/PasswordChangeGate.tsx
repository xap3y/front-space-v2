"use client";

import {useEffect} from "react";
import {usePathname} from "next/navigation";
import {getUser} from "@/lib/auth";

/** Sends the user to the required password change when an admin enabled it during an existing session. */
export default function PasswordChangeGate() {
    const pathname = usePathname();

    useEffect(() => {
        let active = true;
        getUser().then((user) => {
            if (active && user?.passwordChangeRequired) window.location.replace("/login/change-password");
        }).catch(() => {});
        return () => { active = false; };
    }, [pathname]);

    return null;
}
