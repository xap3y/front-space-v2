"use client";

import {useEffect, useRef, useState} from "react";
import {FaFileZipper} from "react-icons/fa6";
import {Button} from "@/components/ui";
import {errorToast} from "@/lib/client";
import {formatBytes, getAlbumZip, startDownload} from "@/lib/albums";
import type {ZipState} from "@/types/album";

type Props = {
    albumId: string;
    password: string | null;
    zip: ZipState;
    onZipChange: (zip: ZipState) => void;
    className?: string;
};

/**
 * Downloads the ZIP the server prepares after uploads. While it is being prepared the button shows the
 * progress and the state is polled, so it turns into a download as soon as the ZIP is ready.
 */
export default function AlbumZipButton({albumId, password, zip, onZipChange, className}: Props) {
    const [busy, setBusy] = useState(false);
    const onChange = useRef(onZipChange);
    onChange.current = onZipChange;
    const waiting = zip.status === "PENDING" || zip.status === "BUILDING" || zip.status === "FAILED";

    useEffect(() => {
        if (!waiting) return;
        let cancelled = false;
        const delay = zip.status === "FAILED" ? 30_000 : zip.status === "BUILDING" ? 2_000 : 5_000;
        const timer = window.setTimeout(async () => {
            if (document.hidden) {
                onChange.current({...zip});
                return;
            }
            try {
                const result = await getAlbumZip(albumId, password);
                if (!cancelled) onChange.current(result.zip);
            } catch {
                if (!cancelled) onChange.current({...zip});
            }
        }, delay);
        return () => {
            cancelled = true;
            window.clearTimeout(timer);
        };
    }, [albumId, password, zip, waiting]);

    if (zip.status === "EMPTY") return null;

    const download = async () => {
        setBusy(true);
        try {
            const result = await getAlbumZip(albumId, password);
            onChange.current(result.zip);
            if (result.url) startDownload(result.url);
        } catch (error) {
            errorToast(error instanceof Error ? error.message : "ZIP is not available");
        } finally {
            setBusy(false);
        }
    };

    if (waiting) {
        const progress = zip.status === "BUILDING" && zip.progressTotal
            ? ` ${Math.round(((zip.progressDone ?? 0) / zip.progressTotal) * 100)} %` : "";
        return (
            <Button icon={<FaFileZipper/>} loading disabled className={className}
                    title="The ZIP is prepared automatically after uploads finish">
                {zip.status === "FAILED" ? "ZIP retrying…" : `Preparing ZIP…${progress}`}
            </Button>
        );
    }

    return (
        <Button icon={<FaFileZipper/>} loading={busy} onClick={download} className={className}
                title={zip.itemCount ? `${zip.itemCount} files` : undefined}>
            Download ZIP{zip.size ? <span className="ml-1 text-zinc-500">· {formatBytes(zip.size)}</span> : null}
        </Button>
    );
}
