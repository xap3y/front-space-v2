"use client";

import {useEffect, useMemo, useState} from "react";
import {FaDownload, FaFile, FaFileAudio, FaFileCode, FaFileExcel, FaFileLines, FaFilePdf, FaFilePowerpoint, FaFileWord, FaFileZipper, FaTrash} from "react-icons/fa6";
import {FaSpinner} from "react-icons/fa";
import {SegmentedControl} from "@/components/ui";
import {AlbumGrid} from "@/components/AlbumGrid";
import {formatBytes} from "@/lib/albums";
import type {AlbumItem} from "@/types/album";

type Sort = "oldest" | "newest";
const SORT_KEY = "space-album-sort";

export type AlbumContentViewProps = {
    items: AlbumItem[];
    columns?: string;
    onRemove?: (item: AlbumItem) => void;
    removingId?: string | null;
    onView?: (item: AlbumItem) => void;
    onDownload: (item: AlbumItem) => void;
};

/** Album content sorted by date: photos and videos in a grid, any other files in a list below it. */
export default function AlbumContentView({items, columns, onRemove, removingId, onView, onDownload}: AlbumContentViewProps) {
    const [sort, setSort] = useState<Sort>("oldest");

    useEffect(() => {
        if (window.localStorage.getItem(SORT_KEY) === "newest") setSort("newest");
    }, []);

    const changeSort = (value: Sort) => {
        setSort(value);
        window.localStorage.setItem(SORT_KEY, value);
    };

    // The server sends oldest first; files uploaded in this session are appended, so sort here too.
    const {media, files} = useMemo(() => {
        const sorted = [...items].sort((a, b) => {
            const difference = new Date(a.date ?? a.uploadedAt).getTime() - new Date(b.date ?? b.uploadedAt).getTime();
            return sort === "oldest" ? difference : -difference;
        });
        return {
            media: sorted.filter(item => item.kind !== "FILE"),
            files: sorted.filter(item => item.kind === "FILE"),
        };
    }, [items, sort]);

    return (
        <div className="space-y-6">
            {items.length > 1 && (
                <div className="flex items-center justify-between gap-3 px-3 sm:px-0">
                    <p className="text-xs text-zinc-500">
                        {media.length} {media.length === 1 ? "photo or video" : "photos and videos"}
                        {files.length > 0 && ` · ${files.length} ${files.length === 1 ? "file" : "files"}`}
                    </p>
                    <SegmentedControl label="Sort by date" value={sort} onChange={changeSort}
                                      options={[{value: "oldest", label: "Oldest"}, {value: "newest", label: "Newest"}]}/>
                </div>
            )}

            {media.length > 0 && (
                <AlbumGrid items={media} columns={columns} onRemove={onRemove} removingId={removingId}
                           onView={onView} onDownload={onDownload}/>
            )}

            {files.length > 0 && (
                <section aria-labelledby="album-files" className="px-3 sm:px-0">
                    <h2 id="album-files" className="mb-2 text-sm font-semibold text-zinc-200">Files</h2>
                    <ul className="divide-y divide-zinc-900 overflow-hidden rounded-lg border border-zinc-800 bg-[#0a0a0a]">
                        {files.map(file => (
                            <li key={file.uniqueId} className="flex items-center gap-3 px-3 py-2.5">
                                <FileIcon type={file.type}/>
                                <div className="min-w-0 flex-1">
                                    <p className="truncate text-sm text-zinc-100">{file.originalName || file.uniqueId}</p>
                                    <p className="truncate text-[11px] text-zinc-500">
                                        {formatBytes(file.size)}
                                        {file.date && ` · ${new Date(file.date).toLocaleDateString()}`}
                                        {file.uploaderName && ` · ${file.uploaderName}`}
                                    </p>
                                </div>
                                <button type="button" onClick={() => onDownload(file)}
                                        aria-label={`Download ${file.originalName || "file"}`} title="Download"
                                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-zinc-300 outline-none hover:bg-zinc-900 hover:text-white focus-visible:ring-2 focus-visible:ring-zinc-400">
                                    <FaDownload className="h-3.5 w-3.5" aria-hidden="true"/>
                                </button>
                                {onRemove && (
                                    <button type="button" onClick={() => onRemove(file)} disabled={removingId === file.uniqueId}
                                            aria-label={`Delete ${file.originalName || "file"}`} title="Delete file"
                                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-red-300 outline-none hover:bg-red-950 focus-visible:ring-2 focus-visible:ring-red-400">
                                        {removingId === file.uniqueId
                                            ? <FaSpinner className="h-3 w-3 motion-safe:animate-spin" aria-hidden="true"/>
                                            : <FaTrash className="h-3 w-3" aria-hidden="true"/>}
                                    </button>
                                )}
                            </li>
                        ))}
                    </ul>
                </section>
            )}
        </div>
    );
}

const ICONS: Array<[RegExp, typeof FaFile, string]> = [
    [/^pdf$/, FaFilePdf, "text-red-300"],
    [/^(docx?|odt|rtf|pages)$/, FaFileWord, "text-sky-300"],
    [/^(xlsx?|ods|csv|numbers)$/, FaFileExcel, "text-emerald-300"],
    [/^(pptx?|odp|key)$/, FaFilePowerpoint, "text-orange-300"],
    [/^(zip|rar|7z|tar|gz|tgz|bz2|xz)$/, FaFileZipper, "text-amber-300"],
    [/^(mp3|wav|flac|m4a|aac|ogg|opus|wma)$/, FaFileAudio, "text-violet-300"],
    [/^(txt|md|log)$/, FaFileLines, "text-zinc-300"],
    [/^(json|xml|html?|css|js|ts|py|java|sql|yml|yaml)$/, FaFileCode, "text-teal-300"],
];

function FileIcon({type}: {type: string}) {
    const extension = (type || "").toLowerCase();
    const [, Icon, color] = ICONS.find(([pattern]) => pattern.test(extension)) ?? [null, FaFile, "text-zinc-400"];
    return (
        <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-zinc-900">
            <Icon className={`h-4 w-4 ${color}`} aria-hidden="true"/>
            {extension && (
                <span className="absolute -bottom-1 rounded bg-zinc-800 px-1 font-mono text-[8px] uppercase leading-3 text-zinc-300">
                    {extension.slice(0, 4)}
                </span>
            )}
        </span>
    );
}
