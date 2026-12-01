import { useState, useEffect } from "react";
import {getUser, peekUser, subscribeUser, updateCachedUser} from "@/lib/auth";
import type {UserObj} from "@/types/user";

type AvatarUpdate = {uid: UserObj["uid"]; avatar: string};

export function publishAvatarUpdate({uid, avatar}: AvatarUpdate) {
    updateCachedUser((user) => user.uid === uid ? {...user, avatar} : user);
}

export function useUser() {
    // A cached user renders immediately; the request below still revalidates the session.
    const [user, setUser] = useState<UserObj | null>(() => peekUser() ?? null);
    const [loadingUser, setLoadingUser] = useState<boolean>(() => peekUser() === undefined);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let active = true;

        const fetchUser = async () => {
            try {
                const user: UserObj | null = await getUser();
                if (!active) {
                    return;
                }
                if (!user) {
                    setError("User not found.");
                    setUser(null);
                    return;
                }
                setError(null);
                setUser(user);
            } catch (err) {
                if (!active) {
                    return;
                }
                console.error("Failed to fetch user:", err);
                setError("Failed to fetch user data.");
            } finally {
                if (active) {
                    setLoadingUser(false);
                }
            }
        };

        const unsubscribe = subscribeUser((next) => {
            if (active && next) setUser(next);
        });
        fetchUser();
        return () => {
            active = false;
            unsubscribe();
        };
    }, []);

    return { user, loadingUser, error };
}
