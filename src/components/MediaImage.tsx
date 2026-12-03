"use client";

import {useState, type ImgHTMLAttributes} from "react";
import {FaRegFileImage} from "react-icons/fa6";
import {canPreviewImage} from "@/lib/core";

type Props = ImgHTMLAttributes<HTMLImageElement> & {
    /** File extension of the stored media, e.g. "cr2" or "png". */
    type?: string | null;
};

/**
 * An <img> that shows a neutral "no preview" tile for formats browsers cannot draw (RAW, PSD, TGA, EXR, ...)
 * or when the image fails to load, instead of the browser's broken-image icon. The file itself is untouched.
 */
export default function MediaImage({type, className, onError, alt, ...props}: Props) {
    const [failed, setFailed] = useState(false);
    const extension = (type || "").toLowerCase();

    if (failed || !canPreviewImage(extension)) {
        return (
            <span role="img" aria-label={alt || "Preview not available"}
                  className={`flex min-h-24 min-w-24 flex-col items-center justify-center gap-1.5 bg-zinc-950 p-3 text-center text-zinc-500 ${className ?? ""}`}>
                <FaRegFileImage aria-hidden="true" className="h-7 w-7 text-zinc-600"/>
                {extension && <span className="font-mono text-xs font-semibold uppercase text-zinc-300">.{extension}</span>}
                <span className="text-[10px]">Preview not available</span>
            </span>
        );
    }

    return (
        // eslint-disable-next-line @next/next/no-img-element
        <img {...props} alt={alt} className={className} onError={event => {
            setFailed(true);
            onError?.(event);
        }}/>
    );
}
