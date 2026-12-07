'use client';

import {useParams} from "next/navigation";
import {useCallback, useEffect, useState} from "react";
import {FaLock, FaPen} from "react-icons/fa6";
import LoadingPage from "@/components/LoadingPage";
import AlbumContentView from "@/components/AlbumContentView";
import AlbumDocuments from "@/components/AlbumDocuments";
import AlbumUploader from "@/components/AlbumUploader";
import AlbumZipButton from "@/components/AlbumZipButton";
import {Button, CopyButton, EmptyState, SecretField} from "@/components/ui";
import {copyToClipboard, errorToast} from "@/lib/client";
import {albumRequest, AlbumRequestError, downloadAlbumUpload} from "@/lib/albums";
import type {AlbumItem, AlbumView} from "@/types/album";

export default function AlbumPage() {
    const {uid} = useParams<{uid: string}>();
    const [album, setAlbum] = useState<AlbumView | null>(null);
    const [loading, setLoading] = useState(true);
    const [needsPassword, setNeedsPassword] = useState(false);
    const [password, setPassword] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [unlockedWith, setUnlockedWith] = useState<string | null>(null);

    const load = useCallback(async (pass?: string) => {
        setLoading(true);
        try {
            setAlbum(await albumRequest<AlbumView>(`/${encodeURIComponent(uid)}/view`, "POST", {password: pass ?? null}));
            setUnlockedWith(pass ?? null);
            setNeedsPassword(false);
            setError(null);
        } catch (err) {
            if (err instanceof AlbumRequestError && err.status === 401) {
                setNeedsPassword(true);
                setError(pass ? err.message : null);
            } else {
                setError(err instanceof Error ? err.message : "Failed to load album");
            }
        } finally {
            setLoading(false);
        }
    }, [uid]);

    useEffect(() => {
        load();
    }, [load]);

    const addUploaded = useCallback((item: AlbumItem) => {
        setAlbum(previous => previous && {
            ...previous,
            items: [...previous.items.filter(existing => existing.uniqueId !== item.uniqueId), item],
            zip: {status: "PENDING"},
        });
    }, []);

    if (loading && !needsPassword) return <LoadingPage/>;

    if (needsPassword) {
        return (
            <section className="flex min-h-[100dvh] w-full items-center justify-center px-4 py-8">
                <form autoComplete="off" noValidate onSubmit={event => { event.preventDefault(); if (password) load(password); }}
                      className="w-full max-w-sm space-y-4 rounded-lg border border-zinc-800 bg-[#0a0a0a] p-5">
                    <div className="flex items-center gap-3">
                        <span className="flex h-9 w-9 items-center justify-center rounded-full border border-amber-900 bg-amber-950/40 text-amber-300">
                            <FaLock className="h-3.5 w-3.5"/>
                        </span>
                        <div>
                            <h1 className="text-sm font-semibold">Protected album</h1>
                            <p className="text-xs text-zinc-500">Enter the password to view it.</p>
                        </div>
                    </div>
                    <SecretField label="Password" value={password} onChange={setPassword} autoFocus placeholder="Album password"
                           error={error ?? undefined} name="album-secret"/>
                    <Button variant="primary" className="w-full" loading={loading} disabled={!password} onClick={() => load(password)}>
                        Open album
                    </Button>
                </form>
            </section>
        );
    }

    if (!album) {
        return (
            <div className="mx-auto max-w-md p-4 pt-24">
                <EmptyState title="Album not found" description={error ?? "The link may be wrong or the album was deleted."}/>
            </div>
        );
    }

    const count = album.items.length;
    const hasMedia = album.items.some(item => item.kind !== "FILE");
    const download = (item: AlbumItem) => item.source === "UPLOAD"
        ? downloadAlbumUpload(album.uniqueId, item.uniqueId, unlockedWith)
            .catch(err => errorToast(err instanceof Error ? err.message : "Download failed"))
        : window.open(item.rawUrl, "_blank", "noopener");
    const uploader = album.canUpload && (
        <AlbumUploader albumId={album.uniqueId} password={unlockedWith} askName={!album.canEdit && !album.hideUploaders}
                       maxUploadBytes={album.maxUploadBytes} onUploaded={addUploaded}
                       className="col-span-2 justify-center sm:col-span-1"/>
    );

    return (
        <main className="mx-auto min-h-[100dvh] w-full max-w-7xl pb-28 pt-5 sm:px-6 sm:pb-16 sm:pt-10">
            <header className="mb-4 px-3 sm:mb-8 sm:px-0">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                    <div className="min-w-0">
                        <h1 className="break-words text-2xl font-bold leading-tight sm:text-3xl">{album.name}</h1>
                        {album.description && (
                            <p className="mt-2 max-w-3xl whitespace-pre-line break-words text-sm text-zinc-400">{album.description}</p>
                        )}
                        <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-500">
                            {album.ownerName && (
                                <>
                                    {album.ownerAvatar
                                        ? <img src={album.ownerAvatar} alt="" className="h-5 w-5 rounded-full"/>
                                        : <span className="flex h-5 w-5 items-center justify-center rounded-full bg-zinc-800 text-[9px] uppercase text-zinc-300">{album.ownerName.slice(0, 2)}</span>}
                                    <span className="text-zinc-300">{album.ownerName}</span>
                                    <span aria-hidden="true">·</span>
                                </>
                            )}
                            <span>{count} {count === 1 ? "item" : "items"}</span>
                            <span aria-hidden="true">·</span>
                            <time dateTime={album.createdAt}>{new Date(album.createdAt).toLocaleDateString()}</time>
                        </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap [&>*]:min-w-0">
                        {uploader}
                        <AlbumDocuments items={album.items} onDownload={download} className="justify-center"/>
                        <AlbumZipButton albumId={album.uniqueId} password={unlockedWith} zip={album.zip}
                                        onZipChange={zip => setAlbum(previous => previous && {...previous, zip})}
                                        className="justify-center"/>
                        <CopyButton onClick={() => copyToClipboard(window.location.href)} className="justify-center">
                            Copy link
                        </CopyButton>
                        {album.canEdit && (
                            <Button icon={<FaPen/>} onClick={() => window.location.assign(`/home/albums/${album.uniqueId}`)}
                                    className="justify-center">
                                Manage
                            </Button>
                        )}
                    </div>
                </div>
            </header>
            {count === 0
                ? (
                    <div className="px-3 sm:px-0">
                        <EmptyState title="This album is empty"
                                    description={album.canUpload ? "Be the first to add photos or files." : "Nothing has been added yet."}/>
                    </div>
                )
                : !hasMedia
                ? <p className="px-3 text-sm text-zinc-500 sm:px-0">This album has documents only – open them with the Documents button.</p>
                : <AlbumContentView items={album.items}
                             onDownload={download}
                             onView={item => {
                                 // Fire-and-forget: a failed log must never interrupt viewing.
                                 albumRequest(`/${encodeURIComponent(album.uniqueId)}/items/${encodeURIComponent(item.uniqueId)}/view`,
                                     "POST", {password: unlockedWith}).catch(() => {});
                             }}/>}
        </main>
    );
}
