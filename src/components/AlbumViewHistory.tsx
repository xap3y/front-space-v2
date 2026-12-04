"use client";

import {useEffect, useState} from "react";
import {FaEye} from "react-icons/fa6";
import {Button, Panel} from "@/components/ui";
import Dialog from "@/components/ui/Dialog";
import Pagination from "@/components/ui/Pagination";
import {albumRequest} from "@/lib/albums";
import type {AlbumViewLog} from "@/types/album";

type PageResult = {content: AlbumViewLog[]; totalPages: number; totalElements: number};

/**
 * Owner-only visit history of an album. IP addresses and user agents appear only when the
 * owner holds the ALBUM_VIEW_IP / ALBUM_VIEW_UA permissions; the API leaves them out otherwise.
 * Rendered as a sidebar panel with the visit count; the full history opens in a dialog.
 */
export default function AlbumViewHistory({albumId, visitCount}: {albumId: string; visitCount: number}) {
    const [open, setOpen] = useState(false);
    const [page, setPage] = useState(0);
    const [entries, setEntries] = useState<AlbumViewLog[]>([]);
    const [pages, setPages] = useState(1);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    useEffect(() => {
        if (!open) return;
        let active = true;
        setLoading(true);
        setError("");
        albumRequest<PageResult>(`/${encodeURIComponent(albumId)}/views?page=${page}`)
            .then(result => {
                if (!active) return;
                setEntries(result.content);
                setPages(Math.max(1, result.totalPages));
            })
            .catch(reason => active && setError(reason instanceof Error ? reason.message : "Failed to load view history"))
            .finally(() => active && setLoading(false));
        return () => { active = false; };
    }, [open, albumId, page]);

    return (
        <>
            <Panel title="Visits">
                <div className="flex items-center justify-between gap-3">
                    <p className="text-xs text-zinc-500">
                        <span className="text-lg font-semibold tabular-nums text-zinc-100">{visitCount}</span>{" "}
                        {visitCount === 1 ? "visit" : "visits"} by others
                    </p>
                    <Button size="small" icon={<FaEye/>} onClick={() => setOpen(true)} aria-haspopup="dialog">
                        View history
                    </Button>
                </div>
            </Panel>
            <Dialog open={open} onClose={() => setOpen(false)} size="lg" title="View history">
                <div className="space-y-3 text-xs">
                    {error ? (
                        <p role="alert" className="py-2 text-red-400">{error}</p>
                    ) : loading ? (
                        <div className="animate-pulse space-y-2" aria-label="Loading view history">
                            {Array.from({length: 3}).map((_, index) => (
                                <div key={index} className="flex h-8 items-center gap-2">
                                    <div className="h-5 w-5 rounded-full bg-white/5"/>
                                    <div className="h-2 w-24 rounded bg-white/5"/>
                                    <div className="ml-auto h-2 w-28 rounded bg-white/5"/>
                                </div>
                            ))}
                        </div>
                    ) : entries.length === 0 ? (
                        <p className="py-3 text-center text-zinc-600">No visits yet.</p>
                    ) : (
                        <div className="divide-y divide-white/5">
                            {entries.map(entry => (
                                <div key={entry.id} className="space-y-1 py-2">
                                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                        {entry.viewer?.avatar && (
                                            // eslint-disable-next-line @next/next/no-img-element
                                            <img src={entry.viewer.avatar} alt="" className="h-5 w-5 rounded-full object-cover"/>
                                        )}
                                        <span className="font-semibold text-zinc-200">{entry.viewer?.username ?? "Anonymous"}</span>
                                        <time className="text-zinc-500" dateTime={entry.time}>{new Date(entry.time).toLocaleString()}</time>
                                        {entry.ip && <span className="text-zinc-400">IP: {entry.ip}</span>}
                                        <span className="text-zinc-500">
                                            {entry.mediaId
                                                ? <>Opened <a href={`/i/${encodeURIComponent(entry.mediaId)}`} target="_blank" rel="noreferrer" className="text-sky-400 hover:underline">{entry.mediaId}</a></>
                                                : "Visited album"}
                                        </span>
                                    </div>
                                    {entry.userAgent && <p className="break-all text-zinc-500">UA: {entry.userAgent}</p>}
                                </div>
                            ))}
                        </div>
                    )}
                    <Pagination page={page + 1} pages={pages} disabled={loading} onChange={nextPage => setPage(nextPage - 1)}/>
                </div>
            </Dialog>
        </>
    );
}
