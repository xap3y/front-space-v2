"use client";

import {useCallback, useEffect, useRef, useState} from "react";
import {FaCheck, FaChevronDown, FaChevronUp, FaCloudArrowUp, FaRotateRight, FaTriangleExclamation, FaXmark} from "react-icons/fa6";
import {FaSpinner} from "react-icons/fa";
import {Button, Field} from "@/components/ui";
import Dialog from "@/components/ui/Dialog";
import {extensionOf, isImageType, isVideoFile} from "@/lib/core";
import {finishAlbumUploads, formatBytes, uploadAlbumFile} from "@/lib/albums";
import type {AlbumItem} from "@/types/album";

type Status = "queued" | "uploading" | "processing" | "done" | "failed";

type Task = {
    id: number;
    file: File;
    status: Status;
    progress: number;
    error?: string;
    /** Rejected before upload (type or size); retrying would not help. */
    fatal?: boolean;
};

const CONCURRENCY = 3;
const NAME_KEY = "space-album-uploader-name";

export type AlbumUploaderProps = {
    albumId: string;
    /** Password the album was opened with; null for public albums and the owner. */
    password: string | null;
    /** Guests may leave their name with the files; the owner is not asked. */
    askName: boolean;
    maxUploadBytes: number;
    onUploaded: (item: AlbumItem) => void;
    /** All files of a batch are done; the server starts preparing the ZIP. */
    onBatchFinished?: () => void;
    label?: string;
    className?: string;
};

let nextTaskId = 1;

/** Upload button with a progress sheet. Files go straight into the album, never into a gallery. */
export default function AlbumUploader({albumId, password, askName, maxUploadBytes, onUploaded, onBatchFinished, label = "Upload photos", className}: AlbumUploaderProps) {
    const input = useRef<HTMLInputElement>(null);
    const [tasks, setTasks] = useState<Task[]>([]);
    const [expanded, setExpanded] = useState(false);
    const [nameOpen, setNameOpen] = useState(false);
    const [name, setName] = useState("");
    const running = useRef(new Set<number>());
    const batchUploaded = useRef(0);
    const callbacks = useRef({onUploaded, onBatchFinished});
    callbacks.current = {onUploaded, onBatchFinished};

    useEffect(() => {
        setName(window.localStorage.getItem(NAME_KEY) ?? "");
    }, []);

    const update = (id: number, patch: Partial<Task>) =>
        setTasks(previous => previous.map(task => task.id === id ? {...task, ...patch} : task));

    const active = tasks.some(task => task.status === "queued" || task.status === "uploading" || task.status === "processing");

    // Warn before leaving the page while files are still uploading.
    useEffect(() => {
        if (!active) return;
        const onBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
        window.addEventListener("beforeunload", onBeforeUnload);
        return () => window.removeEventListener("beforeunload", onBeforeUnload);
    }, [active]);

    const start = useCallback((task: Task) => {
        running.current.add(task.id);
        update(task.id, {status: "uploading", progress: 0, error: undefined});
        uploadAlbumFile(albumId, task.file, {
            password,
            uploaderName: askName ? window.localStorage.getItem(NAME_KEY) : null,
            onProgress: progress => update(task.id, {progress}),
            onProcessing: () => update(task.id, {status: "processing", progress: 1}),
        }).then(item => {
            batchUploaded.current++;
            update(task.id, {status: "done", progress: 1});
            callbacks.current.onUploaded(item);
        }).catch(error => {
            update(task.id, {status: "failed", error: error instanceof Error ? error.message : "Upload failed"});
        }).finally(() => {
            running.current.delete(task.id);
        });
    }, [albumId, password, askName]);

    // Feed the queue whenever a slot is free.
    useEffect(() => {
        const free = CONCURRENCY - tasks.filter(task => task.status === "uploading" || task.status === "processing").length;
        if (free <= 0) return;
        tasks.filter(task => task.status === "queued" && !running.current.has(task.id)).slice(0, free).forEach(start);
    }, [tasks, start]);

    // When the queue drains, let the server prepare the ZIP right away.
    useEffect(() => {
        if (active || batchUploaded.current === 0) return;
        batchUploaded.current = 0;
        finishAlbumUploads(albumId, password).catch(() => {});
        callbacks.current.onBatchFinished?.();
    }, [active, albumId, password]);

    const addFiles = (files: FileList | null) => {
        if (!files?.length) return;
        const added: Task[] = Array.from(files).map(file => {
            const extension = extensionOf(file.name);
            const supported = (isImageType(extension) && extension !== "svg") || isVideoFile(extension);
            const error = !supported ? "Only photos and videos can be uploaded"
                : file.size > maxUploadBytes ? `Larger than ${formatBytes(maxUploadBytes)}`
                : file.size === 0 ? "The file is empty" : undefined;
            return {id: nextTaskId++, file, status: error ? "failed" : "queued", progress: 0, error, fatal: !!error};
        });
        setTasks(previous => [...previous.filter(task => task.status !== "done"), ...added]);
        if (input.current) input.current.value = "";
    };

    const pick = () => {
        if (askName) {
            setNameOpen(true);
            return;
        }
        input.current?.click();
    };

    const confirmName = () => {
        const value = name.trim();
        if (value) window.localStorage.setItem(NAME_KEY, value);
        else window.localStorage.removeItem(NAME_KEY);
        setNameOpen(false);
        input.current?.click();
    };

    const retry = (task: Task) => update(task.id, {status: "queued", progress: 0, error: undefined});
    const retryAll = () => setTasks(previous => previous.map(task =>
        task.status === "failed" && !task.fatal ? {...task, status: "queued", progress: 0, error: undefined} : task));

    const done = tasks.filter(task => task.status === "done").length;
    const failed = tasks.filter(task => task.status === "failed").length;
    const totalBytes = tasks.reduce((sum, task) => sum + task.file.size, 0);
    const sentBytes = tasks.reduce((sum, task) => sum + task.file.size * (task.status === "done" ? 1 : task.progress), 0);
    const percent = totalBytes ? Math.round((sentBytes / totalBytes) * 100) : 0;

    return (
        <>
            <input ref={input} type="file" multiple accept="image/*,video/*" className="hidden"
                   onChange={event => addFiles(event.target.files)}/>
            <Button variant="primary" icon={<FaCloudArrowUp/>} onClick={pick} className={className}>{label}</Button>

            <Dialog open={nameOpen} onClose={() => setNameOpen(false)} title="Upload to this album" footer={
                <>
                    <Button size="small" onClick={() => setNameOpen(false)}>Cancel</Button>
                    <Button variant="primary" size="small" icon={<FaCloudArrowUp/>} onClick={confirmName}>Choose files</Button>
                </>
            }>
                <form autoComplete="off" onSubmit={event => {
                    event.preventDefault();
                    confirmName();
                }}>
                    <Field label="Your name" value={name} onChange={setName} maxLength={60} placeholder="e.g. Anna"
                           name="uploader-name" hint="Optional. Shown next to the photos you upload."/>
                </form>
                <p className="mt-3 text-xs text-zinc-500">
                    Photos and videos up to {formatBytes(maxUploadBytes)} each. Everyone with the link will see them.
                </p>
            </Dialog>

            {tasks.length > 0 && (
                <section aria-label="Uploads" aria-live="polite"
                         className="fixed inset-x-0 bottom-0 z-[90] border-t border-zinc-800 bg-[#0a0a0a]/95 backdrop-blur sm:inset-x-auto sm:bottom-4 sm:right-4 sm:w-96 sm:rounded-lg sm:border"
                         style={{paddingBottom: "env(safe-area-inset-bottom)"}}>
                    <div className="flex items-center gap-3 px-4 py-3">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-zinc-900">
                            {active ? <FaSpinner className="h-3.5 w-3.5 text-zinc-300 motion-safe:animate-spin"/>
                                : failed ? <FaTriangleExclamation className="h-3.5 w-3.5 text-amber-300"/>
                                : <FaCheck className="h-3.5 w-3.5 text-emerald-300"/>}
                        </span>
                        <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium">
                                {active ? `Uploading ${done} of ${tasks.length}` : failed ? `${failed} ${failed === 1 ? "file" : "files"} failed` : `${done} ${done === 1 ? "file" : "files"} uploaded`}
                            </p>
                            <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-zinc-800">
                                <div className={`h-full rounded-full transition-[width] duration-300 ${failed && !active ? "bg-amber-400" : "bg-emerald-400"}`}
                                     style={{width: `${active ? percent : 100}%`}}/>
                            </div>
                        </div>
                        <button type="button" onClick={() => setExpanded(value => !value)}
                                aria-label={expanded ? "Hide file list" : "Show file list"} aria-expanded={expanded}
                                className="flex h-9 w-9 items-center justify-center rounded-full text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100">
                            {expanded ? <FaChevronDown/> : <FaChevronUp/>}
                        </button>
                        {!active && (
                            <button type="button" onClick={() => setTasks([])} aria-label="Close uploads"
                                    className="flex h-9 w-9 items-center justify-center rounded-full text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100">
                                <FaXmark/>
                            </button>
                        )}
                    </div>

                    {!active && tasks.some(task => task.status === "failed" && !task.fatal) && (
                        <div className="flex justify-end px-4 pb-3">
                            <Button size="small" icon={<FaRotateRight/>} onClick={retryAll}>Retry failed</Button>
                        </div>
                    )}

                    {expanded && (
                        <ul className="max-h-[40vh] overflow-y-auto border-t border-zinc-900 px-2 py-2 sm:max-h-72">
                            {tasks.map(task => (
                                <li key={task.id} className="flex items-center gap-3 rounded-md px-2 py-1.5">
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate text-xs text-zinc-200">{task.file.name}</p>
                                        <p className={`truncate text-[11px] ${task.status === "failed" ? "text-red-300" : "text-zinc-500"}`}>
                                            {task.status === "failed" ? task.error
                                                : task.status === "processing" ? "Processing…"
                                                : task.status === "uploading" ? `${Math.round(task.progress * 100)} % of ${formatBytes(task.file.size)}`
                                                : task.status === "done" ? formatBytes(task.file.size) : "Waiting"}
                                        </p>
                                    </div>
                                    {task.status === "failed" && !task.fatal && (
                                        <button type="button" onClick={() => retry(task)} aria-label={`Retry ${task.file.name}`}
                                                className="flex h-8 w-8 items-center justify-center rounded-full text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100">
                                            <FaRotateRight className="h-3 w-3"/>
                                        </button>
                                    )}
                                    {task.status === "done" && <FaCheck className="h-3 w-3 shrink-0 text-emerald-400" aria-label="Uploaded"/>}
                                    {(task.status === "uploading" || task.status === "processing") && (
                                        <FaSpinner className="h-3 w-3 shrink-0 text-zinc-400 motion-safe:animate-spin" aria-hidden="true"/>
                                    )}
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
            )}
        </>
    );
}
