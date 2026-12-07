"use client";

import {useEffect, useMemo, useState} from "react";
import {
    FaDownload, FaFile, FaFileAudio, FaFileCode, FaFileExcel, FaFileLines, FaFilePdf, FaFilePowerpoint, FaFileWord,
    FaFileZipper, FaFolderOpen, FaList, FaTableCellsLarge, FaTrash,
} from "react-icons/fa6";
import {FaSpinner} from "react-icons/fa";
import {Button, SearchField, SegmentedControl} from "@/components/ui";
import Dialog from "@/components/ui/Dialog";
import {formatBytes} from "@/lib/albums";
import type {AlbumItem} from "@/types/album";

type SortKey = "name" | "date" | "size";
type Layout = "list" | "grid";
const LAYOUT_KEY = "space-album-documents-layout";

export type AlbumDocumentsProps = {
    /** Album items; only documents (kind FILE) are shown. */
    items: AlbumItem[];
    onDownload: (item: AlbumItem) => void;
    onRemove?: (item: AlbumItem) => void;
    removingId?: string | null;
    className?: string;
};

/** "Documents" button that opens a drive-like browser of the album's non-media files. */
export default function AlbumDocuments({items, onDownload, onRemove, removingId, className}: AlbumDocumentsProps) {
    const documents = useMemo(() => items.filter(item => item.kind === "FILE"), [items]);
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState("");
    const [sort, setSort] = useState<SortKey>("name");
    const [layout, setLayout] = useState<Layout>("list");

    useEffect(() => {
        if (window.localStorage.getItem(LAYOUT_KEY) === "grid") setLayout("grid");
    }, []);

    const changeLayout = (value: Layout) => {
        setLayout(value);
        window.localStorage.setItem(LAYOUT_KEY, value);
    };

    const shown = useMemo(() => {
        const needle = query.trim().toLowerCase();
        return documents
            .filter(document => !needle || displayName(document).toLowerCase().includes(needle)
                || (document.uploaderName ?? "").toLowerCase().includes(needle))
            .sort((a, b) => sort === "size" ? b.size - a.size
                : sort === "date" ? time(b) - time(a)
                : displayName(a).localeCompare(displayName(b), undefined, {numeric: true, sensitivity: "base"}));
    }, [documents, query, sort]);

    if (documents.length === 0) return null;

    const totalSize = documents.reduce((sum, document) => sum + document.size, 0);

    return (
        <>
            <Button icon={<FaFolderOpen/>} onClick={() => setOpen(true)} className={className}>
                Documents<span className="ml-1 text-zinc-500">· {documents.length}</span>
            </Button>

            <Dialog open={open} onClose={() => setOpen(false)} size="lg" title={
                <span className="flex items-center gap-2">
                    <FaFolderOpen className="text-amber-300" aria-hidden="true"/>
                    Documents
                    <span className="text-xs font-normal text-zinc-500">{documents.length} · {formatBytes(totalSize)}</span>
                </span>
            }>
                <div className="space-y-3">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                        <div className="min-w-0 flex-1">
                            <SearchField label="Search documents" value={query} onChange={setQuery} placeholder="Search by name"/>
                        </div>
                        <div className="flex items-end justify-between gap-2">
                            <SegmentedControl label="Sort" value={sort} onChange={setSort}
                                              options={[{value: "name", label: "Name"}, {value: "date", label: "Date"}, {value: "size", label: "Size"}]}/>
                            <div className="flex gap-1" role="group" aria-label="Layout">
                                <LayoutButton label="List" active={layout === "list"} onClick={() => changeLayout("list")}><FaList/></LayoutButton>
                                <LayoutButton label="Grid" active={layout === "grid"} onClick={() => changeLayout("grid")}><FaTableCellsLarge/></LayoutButton>
                            </div>
                        </div>
                    </div>

                    {shown.length === 0 ? (
                        <p className="py-10 text-center text-sm text-zinc-500">No documents match &ldquo;{query}&rdquo;.</p>
                    ) : layout === "list" ? (
                        <ul className="divide-y divide-zinc-900 overflow-hidden rounded-lg border border-zinc-800">
                            {shown.map(document => (
                                <li key={document.uniqueId} className="flex items-center gap-3 px-3 py-2.5 hover:bg-zinc-950">
                                    <FileIcon type={document.type}/>
                                    <button type="button" onClick={() => onDownload(document)} title={`Download ${displayName(document)}`}
                                            className="min-w-0 flex-1 text-left outline-none focus-visible:underline">
                                        <p className="truncate text-sm text-zinc-100">{displayName(document)}</p>
                                        <p className="truncate text-[11px] text-zinc-500">{details(document)}</p>
                                    </button>
                                    <Actions document={document} onDownload={onDownload} onRemove={onRemove} removingId={removingId}/>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
                            {shown.map(document => (
                                <li key={document.uniqueId}
                                    className="group relative flex flex-col overflow-hidden rounded-lg border border-zinc-800 bg-zinc-950 transition-colors hover:border-zinc-600">
                                    <button type="button" onClick={() => onDownload(document)} title={`Download ${displayName(document)}`}
                                            className="flex flex-1 flex-col outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-zinc-400">
                                        <span className="flex h-24 w-full items-center justify-center bg-zinc-900">
                                            <FileIcon type={document.type} large/>
                                        </span>
                                        <span className="block w-full p-2.5 text-left">
                                            <span className="line-clamp-2 text-xs [overflow-wrap:anywhere] [word-break:normal] text-zinc-100">{displayName(document)}</span>
                                            <span className="mt-1 block truncate text-[11px] text-zinc-500">{formatBytes(document.size)}</span>
                                        </span>
                                    </button>
                                    {onRemove && (
                                        <div className="absolute right-1 top-1">
                                            <RemoveButton document={document} onRemove={onRemove} removingId={removingId} floating/>
                                        </div>
                                    )}
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            </Dialog>
        </>
    );
}

function displayName(document: AlbumItem) {
    return document.originalName || document.uniqueId;
}

function time(document: AlbumItem) {
    return new Date(document.date ?? document.uploadedAt).getTime();
}

function details(document: AlbumItem) {
    return [
        formatBytes(document.size),
        document.date ? new Date(document.date).toLocaleDateString() : null,
        document.uploaderName,
    ].filter(Boolean).join(" · ");
}

function LayoutButton({label, active, onClick, children}: {label: string; active: boolean; onClick: () => void; children: React.ReactNode}) {
    return (
        <button type="button" onClick={onClick} aria-label={label} aria-pressed={active} title={label}
                className={`flex h-9 w-9 items-center justify-center rounded-md border text-sm outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 ${active ? "border-zinc-600 bg-zinc-800 text-white" : "border-zinc-800 text-zinc-500 hover:text-zinc-200"}`}>
            {children}
        </button>
    );
}

function Actions({document, onDownload, onRemove, removingId}: {
    document: AlbumItem;
    onDownload: (item: AlbumItem) => void;
    onRemove?: (item: AlbumItem) => void;
    removingId?: string | null;
}) {
    return (
        <>
            <button type="button" onClick={() => onDownload(document)} aria-label={`Download ${displayName(document)}`} title="Download"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-zinc-300 outline-none hover:bg-zinc-900 hover:text-white focus-visible:ring-2 focus-visible:ring-zinc-400">
                <FaDownload className="h-3.5 w-3.5" aria-hidden="true"/>
            </button>
            {onRemove && <RemoveButton document={document} onRemove={onRemove} removingId={removingId}/>}
        </>
    );
}

function RemoveButton({document, onRemove, removingId, floating}: {
    document: AlbumItem;
    onRemove: (item: AlbumItem) => void;
    removingId?: string | null;
    floating?: boolean;
}) {
    return (
        <button type="button" onClick={() => onRemove(document)} disabled={removingId === document.uniqueId}
                aria-label={`Delete ${displayName(document)}`} title="Delete file"
                className={`flex shrink-0 items-center justify-center rounded-full text-red-300 outline-none hover:bg-red-950 focus-visible:ring-2 focus-visible:ring-red-400 ${floating ? "h-8 w-8 bg-black/70 backdrop-blur md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100" : "h-10 w-10"}`}>
            {removingId === document.uniqueId
                ? <FaSpinner className="h-3 w-3 motion-safe:animate-spin" aria-hidden="true"/>
                : <FaTrash className="h-3 w-3" aria-hidden="true"/>}
        </button>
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

function FileIcon({type, large}: {type: string; large?: boolean}) {
    const extension = (type || "").toLowerCase();
    const [, Icon, color] = ICONS.find(([pattern]) => pattern.test(extension)) ?? [null, FaFile, "text-zinc-400"];
    return (
        <span className={`relative flex shrink-0 items-center justify-center rounded-md ${large ? "h-14 w-14" : "h-10 w-10 bg-zinc-900"}`}>
            <Icon className={`${large ? "h-9 w-9" : "h-4 w-4"} ${color}`} aria-hidden="true"/>
            {extension && (
                <span className={`absolute rounded bg-zinc-800 px-1 font-mono uppercase text-zinc-300 ${large ? "-bottom-2 text-[10px] leading-4" : "-bottom-1 text-[8px] leading-3"}`}>
                    {extension.slice(0, 4)}
                </span>
            )}
        </span>
    );
}
