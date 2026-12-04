import {getApiUrl} from "@/lib/core";
import type {ProfileGallerySettings, PublicGallery} from "@/types/profile";
import type {UserObj} from "@/types/user";

export class ProfileRequestError extends Error {
    constructor(message: string, readonly status: number) {
        super(message);
    }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
    const response = await fetch(`${getApiUrl()}/v1/user${path}`, {
        credentials: "include",
        ...init,
        headers: {"Content-Type": "application/json", "Accept": "application/json"},
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data || data.error) {
        throw new ProfileRequestError(data?.message || "Request failed", response.status);
    }
    return data.message as T;
}

/** Stats card behind `/profile/{uid}`; hidden profiles are served only to their owner and admins. */
export const getProfileCard = (identifier: string) =>
    request<UserObj>(`/profile/${encodeURIComponent(identifier)}`);

export const getPublicGallery = (username: string) =>
    request<PublicGallery>(`/profile/${encodeURIComponent(username)}/gallery`, {credentials: "omit"});

export const getProfileSettings = () => request<ProfileGallerySettings>("/me/profile");

export const saveProfileSettings = (settings: {enabled: boolean; bio: string; albumIds: string[]; imageIds: string[]}) =>
    request<ProfileGallerySettings>("/me/profile", {method: "PUT", body: JSON.stringify(settings)});

export function getPublicProfileUrl(username: string) {
    return `${window.location.origin}/u/${encodeURIComponent(username)}`;
}
