"use client";

import Link from "next/link";
import {useEffect, useState} from "react";
import {FaLock, FaPlus} from "react-icons/fa6";
import {FaExternalLinkAlt} from "react-icons/fa";
import {PiArrowLeftBold, PiUserCircleBold} from "react-icons/pi";
import {AlbumGrid} from "@/components/AlbumGrid";
import AlbumMediaPicker from "@/components/AlbumMediaPicker";
import Surface from "@/components/ui/Surface";
import {Badge, Button, CopyButton, EmptyState, Field, Panel, SaveButton, Skeleton, Toggle} from "@/components/ui";
import {albumRequest, AlbumRequestError} from "@/lib/albums";
import {copyToClipboard, errorToast, okToast} from "@/lib/client";
import {getProfileSettings, getPublicProfileUrl, saveProfileSettings} from "@/lib/profileGallery";
import type {AlbumItem, AlbumSummary} from "@/types/album";
import type {ProfileGallerySettings} from "@/types/profile";

const BIO_LIMIT = 500;

type Changes = Partial<{enabled: boolean; bio: string; albumIds: string[]; imageIds: string[]}>;

export default function PublicProfileClient({username}: {username: string}) {
    const [settings, setSettings] = useState<ProfileGallerySettings | null>(null);
    const [albums, setAlbums] = useState<AlbumSummary[] | null>(null);
    const [albumsAllowed, setAlbumsAllowed] = useState(true);
    const [bio, setBio] = useState("");
    const [busy, setBusy] = useState<string | null>(null);
    const [pickerOpen, setPickerOpen] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        getProfileSettings()
            .then(result => {
                setSettings(result);
                setBio(result.bio ?? "");
            })
            .catch(reason => setError(reason instanceof Error ? reason.message : "Failed to load settings"));
        albumRequest<AlbumSummary[]>("/my")
            .then(setAlbums)
            .catch(reason => {
                // Without the album permission the section is simply not offered.
                if (reason instanceof AlbumRequestError && reason.status === 403) setAlbumsAllowed(false);
                setAlbums([]);
            });
    }, []);

    /** Saves the whole configuration with the given changes; every control persists on its own. */
    const persist = async (key: string, changes: Changes, message?: string) => {
        if (!settings) return false;
        setBusy(key);
        try {
            const saved = await saveProfileSettings({
                enabled: settings.enabled,
                bio: settings.bio ?? "",
                albumIds: settings.albumIds,
                imageIds: settings.media.map(item => item.uniqueId),
                ...changes,
            });
            setSettings(saved);
            if (message) okToast(message);
            return true;
        } catch (reason) {
            errorToast(reason instanceof Error ? reason.message : "Failed to save");
            return false;
        } finally {
            setBusy(null);
        }
    };

    if (error) {
        return (
            <div className="mx-auto max-w-md p-4 pt-16">
                <EmptyState title="Public profile unavailable" description={error}/>
            </div>
        );
    }

    const profileUrl = typeof window === "undefined" ? `/u/${username}` : getPublicProfileUrl(username);
    const featuredIds = settings?.media.map(item => item.uniqueId) ?? [];
    const toggleAlbum = (album: AlbumSummary, checked: boolean) => settings && persist(`album-${album.uniqueId}`, {
        albumIds: checked ? [...settings.albumIds, album.uniqueId] : settings.albumIds.filter(id => id !== album.uniqueId),
    });
    const removeMedia = (item: AlbumItem) => persist(`media-${item.uniqueId}`, {
        imageIds: featuredIds.filter(id => id !== item.uniqueId),
    });

    return (
        <section className="mx-auto w-full max-w-6xl space-y-4 px-3 py-6 pb-16 md:px-6 md:py-8">
            <Surface className="box-primary flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
                <div className="flex items-center gap-3">
                    <Link href="/home/profile" aria-label="Back to profile"
                          className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-800 bg-black/20 text-zinc-400 transition hover:text-white">
                        <PiArrowLeftBold/>
                    </Link>
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/10 text-xl text-violet-400">
                        <PiUserCircleBold/>
                    </span>
                    <div>
                        <h1 className="font-semibold text-white">Public profile</h1>
                        <p className="mt-0.5 text-xs text-zinc-500">Pick the albums and media anyone can see on your profile page.</p>
                    </div>
                </div>
                {settings ? (
                    <div className="flex flex-wrap items-center gap-3">
                        <Toggle label={settings.enabled ? "Public" : "Hidden"} checked={settings.enabled} disabled={busy === "enabled"}
                                onChange={enabled => persist("enabled", {enabled}, enabled ? "Public profile is on" : "Public profile is hidden")}/>
                        {settings.enabled && (
                            <>
                                <CopyButton size="small" onClick={() => copyToClipboard(profileUrl)}>Copy link</CopyButton>
                                <Button size="small" icon={<FaExternalLinkAlt/>} onClick={() => window.open(`/u/${encodeURIComponent(username)}`, "_blank", "noopener")}>
                                    Open
                                </Button>
                            </>
                        )}
                    </div>
                ) : <Skeleton width={180} height={28}/>}
            </Surface>

            {settings && !settings.enabled && (
                <p className="rounded-md border border-zinc-800 bg-black/20 px-4 py-3 text-xs text-zinc-400">
                    Your profile page <span className="font-mono text-zinc-300">/u/{username}</span> is hidden. You can prepare it here and turn it on when it is ready.
                </p>
            )}

            <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
                <Panel title="Featured media" actions={
                    <Button size="small" variant="primary" icon={<FaPlus/>} disabled={!settings} onClick={() => setPickerOpen(true)}>Add media</Button>
                }>
                    {!settings ? (
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                            {[0, 1, 2].map(index => <div key={index} className="aspect-square animate-pulse rounded-md bg-zinc-900"/>)}
                        </div>
                    ) : settings.media.length === 0 ? (
                        <EmptyState title="No media featured" description="Add public images and videos to show them on your profile."/>
                    ) : (
                        <AlbumGrid items={settings.media} onRemove={removeMedia}
                                   removingId={busy?.startsWith("media-") ? busy.slice(6) : null}
                                   columns="grid-cols-2 sm:grid-cols-3 xl:grid-cols-4"/>
                    )}
                </Panel>

                <aside className="space-y-4">
                    <Panel title="About">
                        <form className="space-y-3" autoComplete="off" onSubmit={event => event.preventDefault()}>
                            <Field label="Bio" value={bio} onChange={setBio} multiline rows={4} maxLength={BIO_LIMIT}
                                   inputClassName="!h-auto !py-2" placeholder="A few words about you"
                                   hint={`${bio.length}/${BIO_LIMIT} · Social links come from your social profiles.`}/>
                            <div className="flex items-center justify-between gap-2">
                                <Link href="/home/profile/socials" className="text-xs text-sky-400 hover:underline">Edit social profiles</Link>
                                <SaveButton size="small" loading={busy === "bio"} disabled={!settings || bio.trim() === (settings.bio ?? "")}
                                            onClick={() => persist("bio", {bio}, "Bio saved")}>
                                    Save
                                </SaveButton>
                            </div>
                        </form>
                    </Panel>

                    {albumsAllowed && (
                        <Panel title="Albums">
                            {!albums || !settings ? (
                                <div className="space-y-2">{[0, 1].map(index => <Skeleton key={index} width="100%" height={20}/>)}</div>
                            ) : albums.length === 0 ? (
                                <p className="text-xs text-zinc-500">You have no albums yet. <Link href="/home/albums" className="text-sky-400 hover:underline">Create one</Link>.</p>
                            ) : (
                                <ul className="space-y-1">
                                    {albums.map(album => {
                                        const checked = settings.albumIds.includes(album.uniqueId);
                                        return (
                                            <li key={album.uniqueId} className="flex items-center justify-between gap-2 rounded-md px-1 py-1.5">
                                                <div className="min-w-0">
                                                    <Toggle label={album.name} checked={checked}
                                                            disabled={busy !== null || ((album.passwordProtected || album.hideUploaders) && !checked)}
                                                            onChange={value => toggleAlbum(album, value)}/>
                                                </div>
                                                {album.passwordProtected
                                                    ? <Badge tone="warning"><FaLock className="mr-1 h-2.5 w-2.5"/>Password</Badge>
                                                    : album.hideUploaders
                                                    ? <Badge>Uploaders hidden</Badge>
                                                    : <span className="shrink-0 text-[11px] text-zinc-500">{album.itemCount} {album.itemCount === 1 ? "item" : "items"}</span>}
                                            </li>
                                        );
                                    })}
                                </ul>
                            )}
                            <p className="mt-3 text-[11px] text-zinc-500">Password-protected albums cannot be shown on the profile.</p>
                        </Panel>
                    )}
                </aside>
            </div>

            <AlbumMediaPicker open={pickerOpen} onClose={() => setPickerOpen(false)} existingIds={featuredIds}
                              allowProtected={false} title="Feature media on your profile" actionLabel="Feature"
                              existingHint="Already on your profile"
                              onAdd={ids => persist("media", {imageIds: [...featuredIds, ...ids]},
                                  ids.length === 1 ? "1 item featured" : `${ids.length} items featured`)}/>
        </section>
    );
}
