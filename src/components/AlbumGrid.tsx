"use client";

import {type ReactNode, useEffect, useRef, useState} from "react";
import {FaLock, FaPlay, FaTrash} from "react-icons/fa6";
import {FaSpinner} from "react-icons/fa";
import {isVideoFile} from "@/lib/core";
import MediaImage from "@/components/MediaImage";
import AlbumLightbox from "@/components/AlbumLightbox";
import type {AlbumItem} from "@/types/album";

/** A titled part of the grid, e.g. one year or month. */
export type AlbumGridSection = {
    key: string;
    header: ReactNode;
    items: AlbumItem[];
};

export type AlbumGridProps = {
    items: AlbumItem[];
    /** Splits the grid into titled sections; the viewer still swipes across all of them. */
    sections?: AlbumGridSection[];
    onRemove?: (item: AlbumItem) => void;
    removingId?: string | null;
    /** Tailwind grid-cols/gap classes; defaults to a dense phone-gallery grid. */
    columns?: string;
    /** Called once each time an item is shown in the viewer. */
    onView?: (item: AlbumItem) => void;
    /** Downloads the original of an item from the viewer. */
    onDownload?: (item: AlbumItem) => void;
};

/** Dense media grid with a swipeable full-screen viewer. Protected gallery items link to their own page. */
export function AlbumGrid({
    items,
    sections,
    onRemove,
    removingId,
    columns = "grid-cols-3 gap-0.5 sm:grid-cols-4 sm:gap-1 md:grid-cols-5 xl:grid-cols-6",
    onView,
    onDownload,
}: AlbumGridProps) {
    const groups: AlbumGridSection[] = sections ?? [{key: "all", header: null, items}];
    const viewable = groups.flatMap(group => group.items).filter(item => !item.locked);
    // Tracked by id, not position: items added while the viewer is open (finished uploads) can land
    // before the current one in the sorted list and would otherwise shift what is shown.
    const [activeId, setActiveId] = useState<string | null>(null);
    const lastIndex = useRef(0);
    const foundIndex = activeId === null ? -1 : viewable.findIndex(item => item.uniqueId === activeId);
    // When the open item was removed, stay open on its neighbour (the effect below adopts its id).
    const active = activeId === null || viewable.length === 0 ? null
        : foundIndex >= 0 ? foundIndex : Math.min(lastIndex.current, viewable.length - 1);
    if (active !== null) lastIndex.current = active;
    const current = active === null ? null : viewable[active];
    const setActive = (index: number | null) => setActiveId(index === null ? null : viewable[index]?.uniqueId ?? null);
    const onViewRef = useRef(onView);
    onViewRef.current = onView;

    useEffect(() => {
        if (current) onViewRef.current?.(current);
    }, [current?.uniqueId]); // eslint-disable-line react-hooks/exhaustive-deps

    // The open item was removed: show its neighbour, or close when nothing is left.
    useEffect(() => {
        if (activeId === null || foundIndex >= 0) return;
        setActiveId(active === null ? null : viewable[active].uniqueId);
    }, [activeId, foundIndex, active, viewable]);

    return (
        <>
            {groups.map(group => (
                <div key={group.key}>
                    {group.header}
                    <ul className={`grid ${columns}`}>
                        {group.items.map(item => (
                            <li key={item.uniqueId} className="group relative aspect-square overflow-hidden bg-zinc-900 sm:rounded-sm">
                                {item.locked ? (
                                    // Visitors get no link for a locked item (the API leaves it out), only the owner does.
                                    item.portalUrl ? (
                                        <a href={item.portalUrl} target="_blank" rel="noreferrer"
                                           className="flex h-full w-full flex-col items-center justify-center gap-2 p-2 text-center text-[11px] text-zinc-500 hover:text-zinc-200">
                                            <FaLock className="h-5 w-5 text-amber-300"/>
                                            Protected · open to unlock
                                        </a>
                                    ) : (
                                        <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-2 text-center text-[11px] text-zinc-500">
                                            <FaLock className="h-5 w-5 text-amber-300"/>
                                            Protected
                                        </div>
                                    )
                                ) : (
                                    <button type="button" aria-label={`View ${item.originalName || item.description || item.uniqueId}`}
                                            onClick={() => setActive(viewable.indexOf(item))}
                                            className="block h-full w-full cursor-zoom-in outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-zinc-300">
                                        <Tile item={item}/>
                                    </button>
                                )}
                                {onRemove && (
                                    <button type="button" onClick={() => onRemove(item)} disabled={removingId === item.uniqueId}
                                            aria-label={item.source === "UPLOAD" ? "Delete file" : "Remove from album"}
                                            title={item.source === "UPLOAD" ? "Delete file" : "Remove from album"}
                                            className="absolute right-1 top-1 flex h-8 w-8 items-center justify-center rounded-full bg-black/65 text-red-300 outline-none backdrop-blur transition-opacity hover:bg-red-950 focus-visible:ring-2 focus-visible:ring-red-400 md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100">
                                        {removingId === item.uniqueId
                                            ? <FaSpinner className="h-3 w-3 motion-safe:animate-spin" aria-hidden="true"/>
                                            : <FaTrash className="h-3 w-3" aria-hidden="true"/>}
                                    </button>
                                )}
                            </li>
                        ))}
                    </ul>
                </div>
            ))}

            {active !== null && current && (
                <AlbumLightbox items={viewable} index={active} onIndexChange={setActive}
                               onClose={() => setActive(null)} onDownload={onDownload}/>
            )}
        </>
    );
}

function Tile({item}: {item: AlbumItem}) {
    const video = isVideoFile(item.type);
    const still = item.thumbUrl ?? (video ? item.posterUrl : item.rawUrl);
    return (
        <>
            {video && !still ? (
                <video src={`${item.rawUrl}#t=0.1`} muted playsInline preload="metadata"
                       className="pointer-events-none h-full w-full object-cover"/>
            ) : (
                <MediaImage type={item.thumbUrl || video ? "jpg" : item.type} src={still ?? undefined}
                            alt={item.originalName || item.description || ""} loading="lazy" decoding="async" draggable={false}
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"/>
            )}
            {video && (
                <span className="pointer-events-none absolute bottom-1 left-1 rounded-full bg-black/60 p-1.5">
                    <FaPlay className="h-2.5 w-2.5 translate-x-px" aria-hidden="true"/>
                </span>
            )}
        </>
    );
}
