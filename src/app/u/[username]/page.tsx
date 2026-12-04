'use client';

import Link from "next/link";
import {useParams} from "next/navigation";
import {useEffect, useState} from "react";
import {FaPlay} from "react-icons/fa6";
import {MdPhotoLibrary} from "react-icons/md";
import LoadingPage from "@/components/LoadingPage";
import {AlbumGrid} from "@/components/AlbumGrid";
import MediaImage from "@/components/MediaImage";
import ProfileSocialLinks from "@/components/ProfileSocialLinks";
import {Badge, CopyButton, EmptyState} from "@/components/ui";
import {copyToClipboard, getUserRoleBadge} from "@/lib/client";
import {isVideoFile} from "@/lib/core";
import {getPublicGallery, ProfileRequestError} from "@/lib/profileGallery";
import type {AlbumSummary} from "@/types/album";
import type {PublicGallery} from "@/types/profile";

function AlbumCard({album}: {album: AlbumSummary}) {
    const video = isVideoFile(album.coverType ?? "");
    const posterless = album.coverUrl && video && !album.coverUrl.includes("/poster/");
    return (
        <article className="group relative overflow-hidden rounded-md border border-zinc-800 bg-[#0a0a0a] transition-colors hover:border-zinc-600">
            <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden bg-zinc-900">
                {!album.coverUrl ? (
                    <MdPhotoLibrary className="h-10 w-10 text-zinc-700" aria-hidden="true"/>
                ) : posterless ? (
                    <video src={`${album.coverUrl}#t=0.1`} muted playsInline preload="metadata" className="h-full w-full object-cover"/>
                ) : (
                    <MediaImage type={video ? "jpg" : album.coverType} src={album.coverUrl} alt="" loading="lazy"
                                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"/>
                )}
                {album.coverUrl && video && (
                    <span className="absolute bottom-2 left-2 rounded bg-black/70 p-1.5"><FaPlay className="h-2.5 w-2.5"/></span>
                )}
            </div>
            <div className="p-3">
                {/* Stretched link: the whole card opens the album. */}
                <Link href={`/album/${album.uniqueId}`} className="block truncate text-sm font-semibold text-zinc-100 after:absolute after:inset-0">
                    {album.name}
                </Link>
                <p className="mt-1 text-xs text-zinc-500">{album.itemCount} {album.itemCount === 1 ? "item" : "items"}</p>
            </div>
        </article>
    );
}

export default function PublicProfilePage() {
    const {username} = useParams<{username: string}>();
    const [gallery, setGallery] = useState<PublicGallery | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let active = true;
        getPublicGallery(decodeURIComponent(username))
            .then(result => {
                if (!active) return;
                setGallery(result);
                document.title = `${result.profile.username} - Space`;
            })
            .catch(reason => active && setError(reason instanceof ProfileRequestError && reason.status === 404
                ? "This profile does not exist or is not public."
                : reason instanceof Error ? reason.message : "Failed to load profile"));
        return () => { active = false; };
    }, [username]);

    if (error) {
        return (
            <div className="mx-auto max-w-md p-4 pt-24">
                <EmptyState title="Profile not found" description={error}/>
            </div>
        );
    }
    if (!gallery) return <LoadingPage/>;

    const {profile, bio, albums, media} = gallery;
    const empty = albums.length === 0 && media.length === 0;

    return (
        <main className="mx-auto min-h-screen w-full max-w-7xl px-3 pb-16 pt-6 sm:px-6 sm:pt-10">
            <header className="mb-8 flex flex-col gap-5 border-b border-zinc-800 pb-6 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex min-w-0 gap-4">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={profile.avatar || "/images/default-avatar.svg"} alt=""
                         className="h-16 w-16 shrink-0 rounded-full border border-zinc-800 object-cover sm:h-20 sm:w-20"/>
                    <div className="min-w-0 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                            <h1 className="break-words text-2xl font-bold sm:text-3xl">{profile.username}</h1>
                            {getUserRoleBadge(profile.role)}
                        </div>
                        <p className="text-xs text-zinc-500">
                            Joined <time dateTime={profile.createdAt}>{new Date(profile.createdAt).toLocaleDateString()}</time>
                        </p>
                        {bio && <p className="max-w-2xl whitespace-pre-line break-words text-sm text-zinc-300">{bio}</p>}
                        <ProfileSocialLinks socials={profile.socials}/>
                    </div>
                </div>
                <div className="shrink-0">
                    <CopyButton onClick={() => copyToClipboard(window.location.href)}>Copy link</CopyButton>
                </div>
            </header>

            {empty && <EmptyState title="Nothing shared yet" description={`${profile.username} has not picked anything to show here.`}/>}

            {albums.length > 0 && (
                <section aria-labelledby="profile-albums" className="mb-10">
                    <div className="mb-3 flex items-center gap-2">
                        <h2 id="profile-albums" className="text-sm font-semibold uppercase tracking-wider text-zinc-400">Albums</h2>
                        <Badge>{albums.length}</Badge>
                    </div>
                    <div className="grid grid-cols-2 gap-2 sm:gap-3 md:grid-cols-3 xl:grid-cols-4">
                        {albums.map(album => <AlbumCard key={album.uniqueId} album={album}/>)}
                    </div>
                </section>
            )}

            {media.length > 0 && (
                <section aria-labelledby="profile-media">
                    <div className="mb-3 flex items-center gap-2">
                        <h2 id="profile-media" className="text-sm font-semibold uppercase tracking-wider text-zinc-400">Media</h2>
                        <Badge>{media.length}</Badge>
                    </div>
                    <AlbumGrid items={media} columns="grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5"/>
                </section>
            )}
        </main>
    );
}
