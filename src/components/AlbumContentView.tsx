"use client";

import {useEffect, useMemo, useState} from "react";
import {SegmentedControl} from "@/components/ui";
import {AlbumGrid, type AlbumGridSection} from "@/components/AlbumGrid";
import type {AlbumItem} from "@/types/album";

type Sort = "oldest" | "newest";
const SORT_KEY = "space-album-sort";

export type AlbumContentViewProps = {
    /** Album items; documents (kind FILE) are left out here and shown by AlbumDocuments. */
    items: AlbumItem[];
    columns?: string;
    onRemove?: (item: AlbumItem) => void;
    removingId?: string | null;
    onView?: (item: AlbumItem) => void;
    onDownload: (item: AlbumItem) => void;
};

const itemTime = (item: AlbumItem) => new Date(item.date ?? item.uploadedAt).getTime();

/**
 * Photos and videos laid out like a phone photo library: split by year, then by month with a header
 * that stays on top while scrolling through it. The viewer swipes across the whole album.
 */
export default function AlbumContentView({items, columns, onRemove, removingId, onView, onDownload}: AlbumContentViewProps) {
    const [sort, setSort] = useState<Sort>("oldest");

    useEffect(() => {
        if (window.localStorage.getItem(SORT_KEY) === "newest") setSort("newest");
    }, []);

    const changeSort = (value: Sort) => {
        setSort(value);
        window.localStorage.setItem(SORT_KEY, value);
    };

    const {media, sections} = useMemo(() => {
        const sorted = items
            .filter(item => item.kind !== "FILE")
            .sort((a, b) => sort === "oldest" ? itemTime(a) - itemTime(b) : itemTime(b) - itemTime(a));

        const months: Array<{key: string; year: number | null; date: Date | null; items: AlbumItem[]}> = [];
        for (const item of sorted) {
            const time = itemTime(item);
            const date = Number.isFinite(time) ? new Date(time) : null;
            const key = date ? `${date.getFullYear()}-${date.getMonth()}` : "undated";
            const last = months[months.length - 1];
            if (last?.key === key) last.items.push(item);
            else months.push({key, year: date?.getFullYear() ?? null, date, items: [item]});
        }

        const yearCounts = new Map<number | null, number>();
        months.forEach(month => yearCounts.set(month.year, (yearCounts.get(month.year) ?? 0) + month.items.length));

        const result: AlbumGridSection[] = months.map((month, index) => {
            const firstOfYear = index === 0 || months[index - 1].year !== month.year;
            const count = yearCounts.get(month.year) ?? 0;
            return {
                key: month.key,
                items: month.items,
                header: (
                    <>
                        {firstOfYear && (
                            <div className="flex items-baseline justify-between gap-3 px-3 pb-1 pt-6 sm:px-0">
                                <h2 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">{month.year ?? "Undated"}</h2>
                                <span className="text-xs tabular-nums text-zinc-500">{count} {count === 1 ? "item" : "items"}</span>
                            </div>
                        )}
                        <h3 className="sticky top-0 z-10 bg-gradient-to-b from-black via-black/80 to-transparent px-3 pb-2.5 pt-2 text-sm font-semibold capitalize text-zinc-100 backdrop-blur-[2px] sm:px-0">
                            {month.date
                                ? month.date.toLocaleDateString(undefined, {month: "long", year: "numeric"})
                                : "Unknown date"}
                            <span className="ml-2 text-xs font-normal normal-case tabular-nums text-zinc-500">{month.items.length}</span>
                        </h3>
                    </>
                ),
            };
        });
        return {media: sorted, sections: result};
    }, [items, sort]);

    if (media.length === 0) return null;

    return (
        <div>
            <div className="flex items-center justify-between gap-3 px-3 sm:px-0">
                <p className="text-xs text-zinc-500">
                    {media.length} {media.length === 1 ? "photo or video" : "photos and videos"}
                </p>
                {media.length > 1 && (
                    <SegmentedControl label="Sort by date" value={sort} onChange={changeSort}
                                      options={[{value: "oldest", label: "Oldest"}, {value: "newest", label: "Newest"}]}/>
                )}
            </div>
            <AlbumGrid items={media} sections={sections} columns={columns} onRemove={onRemove} removingId={removingId}
                       onView={onView} onDownload={onDownload}/>
        </div>
    );
}
