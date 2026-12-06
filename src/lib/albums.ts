import {getApiUrl} from "@/lib/core";
import type {AlbumItem, UploadInit, ZipDownload} from "@/types/album";

export class AlbumRequestError extends Error {
    constructor(message: string, readonly status: number) {
        super(message);
    }
}

/** Calls `/v1/album{path}` with the session cookie and returns the response payload. */
export async function albumRequest<T>(path: string, method = "GET", body?: unknown): Promise<T> {
    const response = await fetch(`${getApiUrl()}/v1/album${path}`, {
        method,
        credentials: "include",
        headers: {"Content-Type": "application/json", "Accept": "application/json"},
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data || data.error) {
        throw new AlbumRequestError(data?.message || "Request failed", response.status);
    }
    return data.message as T;
}

export function getAlbumShareUrl(uniqueId: string) {
    return `${window.location.origin}/album/${uniqueId}`;
}

export function formatBytes(bytes: number | null | undefined): string {
    if (!bytes || bytes < 0) return "0 B";
    const units = ["B", "KB", "MB", "GB", "TB"];
    const exponent = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
    const value = bytes / 1024 ** exponent;
    return `${value >= 100 || exponent === 0 ? Math.round(value) : value.toFixed(1)} ${units[exponent]}`;
}

/** Starts a browser download of a URL that is served as an attachment. */
export function startDownload(url: string) {
    const link = document.createElement("a");
    link.href = url;
    link.rel = "noopener";
    document.body.appendChild(link);
    link.click();
    link.remove();
}

const albumPath = (albumId: string) => `/${encodeURIComponent(albumId)}`;

export function getAlbumZip(albumId: string, password: string | null) {
    return albumRequest<ZipDownload>(`${albumPath(albumId)}/zip`, "POST", {password});
}

export async function downloadAlbumUpload(albumId: string, fileId: string, password: string | null) {
    const {url} = await albumRequest<{url: string}>(
        `${albumPath(albumId)}/uploads/${encodeURIComponent(fileId)}/download`, "POST", {password});
    startDownload(url);
}

/** Tells the server an upload batch is done, so the ZIP is prepared right away. */
export function finishAlbumUploads(albumId: string, password: string | null) {
    return albumRequest<string>(`${albumPath(albumId)}/uploads/finished`, "POST", {password});
}

function putFile(url: string, file: File, contentType: string, onProgress: (loaded: number) => void, signal?: AbortSignal) {
    return new Promise<void>((resolve, reject) => {
        const request = new XMLHttpRequest();
        request.open("PUT", url);
        request.setRequestHeader("Content-Type", contentType);
        request.upload.onprogress = event => onProgress(event.loaded);
        request.onload = () => request.status >= 200 && request.status < 300
            ? resolve()
            : reject(new Error(`Storage rejected the upload (${request.status})`));
        request.onerror = () => reject(new Error("Network error while uploading"));
        request.onabort = () => reject(new DOMException("Upload cancelled", "AbortError"));
        signal?.addEventListener("abort", () => request.abort(), {once: true});
        request.send(file);
    });
}

export type AlbumUploadOptions = {
    password: string | null;
    uploaderName?: string | null;
    onProgress?: (fraction: number) => void;
    onProcessing?: () => void;
    signal?: AbortSignal;
};

/**
 * Uploads one file into an album: reserve it, PUT it straight to storage, then confirm it so the server
 * builds the preview. Network failures of the storage upload are retried once.
 */
export async function uploadAlbumFile(albumId: string, file: File, options: AlbumUploadOptions): Promise<AlbumItem> {
    const base = albumPath(albumId);
    const init = await albumRequest<UploadInit>(`${base}/uploads`, "POST", {
        password: options.password,
        fileName: file.name,
        size: file.size,
        uploaderName: options.uploaderName || null,
    });

    const report = (loaded: number) => options.onProgress?.(file.size ? Math.min(1, loaded / file.size) : 1);
    try {
        await putFile(init.uploadUrl, file, init.contentType, report, options.signal);
    } catch (error) {
        if (options.signal?.aborted) throw error;
        await putFile(init.uploadUrl, file, init.contentType, report, options.signal);
    }

    options.onProgress?.(1);
    options.onProcessing?.();
    return albumRequest<AlbumItem>(`${base}/uploads/${encodeURIComponent(init.fileId)}/complete`, "POST",
        {password: options.password});
}
