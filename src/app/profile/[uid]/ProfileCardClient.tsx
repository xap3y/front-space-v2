"use client";

import Link from "next/link";
import {FaEyeSlash} from "react-icons/fa6";
import {UserProfile} from "@/components/UserProfile";
import type {UserObj} from "@/types/user";

export default function ProfileCardClient({user}: {user: UserObj}) {
    return (
        <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-dark-grey2 py-6">
            {user.publicProfile === false ? (
                <p className="mx-3 flex max-w-lg items-center gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                    <FaEyeSlash className="shrink-0"/>
                    This profile is not public. Only the user and admins can see this page.
                </p>
            ) : (
                <Link href={`/u/${encodeURIComponent(user.username)}`} className="text-xs text-sky-400 hover:underline">
                    Open public profile
                </Link>
            )}
            <UserProfile user={user}/>
        </div>
    );
}
