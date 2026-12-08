import {DefaultResponse} from "@/types/core";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8012";

// Keep in sync with the backend registry (space-api MediaFormats).
const VIDEO_EXTENSIONS = ['mp4', 'm4v', 'mov', 'qt', 'webm', 'mkv', 'avi', 'flv', 'f4v', 'wmv', 'asf', 'ogg', 'ogv',
    'mpeg', 'mpg', 'm1v', 'm2v', 'mpv', 'mod', 'tod', 'dv', 'vob', 'ts', 'mts', 'm2ts', '3gp', '3g2', 'mxf', 'rm', 'rmvb', 'drc'];
const CAMERA_RAW_EXTENSIONS = ['raw', 'dng', 'cr2', 'cr3', 'crw', 'nef', 'nrw', 'arw', 'srf', 'sr2', 'orf', 'rw2', 'raf', 'pef',
    'srw', 'x3f', 'erf', 'kdc', 'dcr', 'mrw', '3fr', 'iiq', 'rwl'];
/** Stored as uploaded but most browsers cannot draw them, so the UI shows a placeholder instead of a broken image. */
const NO_PREVIEW_IMAGE_EXTENSIONS = [...CAMERA_RAW_EXTENSIONS, 'psd', 'tga', 'jp2', 'j2k', 'exr', 'hdr', 'jxl',
    'pbm', 'pgm', 'ppm', 'pnm', 'xpm', 'pict', 'pct', 'dds'];
const IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'jpe', 'jfif', 'jif', 'pjpeg', 'pjp', 'png', 'apng', 'gif', 'bmp', 'webp', 'avif', 'heic', 'heif',
    'svg', 'tif', 'tiff', 'ico', 'cur', 'xbm', ...NO_PREVIEW_IMAGE_EXTENSIONS];

/** Extensions for file pickers, because browsers often report no MIME type for RAW, PSD, MXF or RealMedia files. */
export const UPLOAD_ACCEPT: Record<string, string[]> = {
    'image/*': IMAGE_EXTENSIONS.map(ext => `.${ext}`),
    'video/*': VIDEO_EXTENSIONS.map(ext => `.${ext}`),
};
export const UPLOAD_ACCEPT_ATTRIBUTE = ['image/*', 'video/*', ...UPLOAD_ACCEPT['image/*'], ...UPLOAD_ACCEPT['video/*']].join(',');

const supportedLocales = ['en', 'ru', 'cs', 'pl', 'ua', 'de', 'sk'];

export function getApiUrl() {
    return process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8012";
}

/** Public R2 address of this environment's bucket folder (S3_KEY_PREFIX). */
export function getStorageUrl() {
    const base = (process.env.NEXT_PUBLIC_STORAGE_URL || "http://127.0.0.1:8012").replace(/\/+$/, "");
    const folder = (process.env.NEXT_PUBLIC_S3_KEY_PREFIX ?? "").trim().replace(/^\/+|\/+$/g, "");
    return folder ? `${base}/${folder}` : base;
}

export function getR2VideoUrl(kind: "media" | "files", uniqueId: string) {
    return `${getStorageUrl().replace(/\/$/, "")}/${kind}/${encodeURIComponent(uniqueId)}`;
}

export function getDefaultLocale(): string {
    const locale = process.env.NEXT_PUBLIC_DEFAULT_LOCALE || "en";

    if (!supportedLocales.includes(locale)) {
        return "en";
    }

    return locale;
}

export function getApiKey() {
    return process.env.API_KEY || "null_API";
}

export function getCurlHeaders(apiKey: string = getApiKey(), noAuth: boolean = false) {

    const data: HeadersInit = {
        'Access-Control-Allow-Origin': "*",
        'Content-Type': 'application/json',
        'Accept': 'application/json',
    }
    if (!noAuth) {
        data['x-api-key'] = apiKey;
    }
    return data;
}

export async function postApi(url: string, body: any, apiKey: string) {
    const response = await fetch(API_URL + url, {
        method: "POST",
        headers: getCurlHeaders(apiKey),
        body: JSON.stringify(body)
    })

    if (!response.ok) {
        return null;
    }

    const data = await response.json();

    if (!validateResponse(data)) {
        return null;
    }

    return data["message"];

}

export async function postApiForm(url: string, body: FormData, apiKey: string) {
    const response = await fetch(API_URL + url, {
        method: "POST",
        headers: {
            'x-api-key': apiKey,
            "Access-Control-Allow-Origin": "*"
        },
        body: body
    })

    if (!response.ok) {
        return null;
    }

    const data = await response.json();

    if (!validateResponse(data)) {
        return null;
    }

    return data["message"];

}

export function validateResponse(data: any): boolean {
    return !data["error"] && data["message"];
}

export async function getValidatedResponse(url: string, noAuth: boolean = false): Promise<DefaultResponse> {
    try {
        const response = await fetch(getApiUrl() + url, {
            method: 'GET',
            headers: getCurlHeaders(getApiKey(), noAuth)
        });

        //console.log("DATA ARE " + JSON.stringify(response))
        const data = await response.json();

        //console.log("response2 is " + JSON.stringify(data))
        if (!response.ok) {
            if (response.status.toString().startsWith("4")) {
                return {error: true, message: data.message || "client error"} as DefaultResponse;
            } else {
                return {error: true, message: "Server error"} as DefaultResponse;
            }
        }

        //const data = await response.json();

        if (!validateResponse(data)) {
            return {error: true, message: "Failed to validate data"} as DefaultResponse;
        }

        return {error: false, message: data["data"], data: data["message"], count: data["count"]} as DefaultResponse;
        //return data["message"];
    } catch (e) {
        return {error: true, message: "Server error"} as DefaultResponse;
    }
}

export function isVideoFile(type: string): boolean {
    const ext = type.toLowerCase();
    return VIDEO_EXTENSIONS.includes(ext || "");
}

/** Lower-case extension of a file name without the dot, or an empty string. */
export function extensionOf(fileName: string): string {
    const dot = fileName.lastIndexOf('.');
    return dot < 0 ? '' : fileName.slice(dot + 1).toLowerCase();
}

/** False for image formats a browser cannot render (RAW, PSD, TGA, EXR, ...). */
export function canPreviewImage(type: string | null | undefined): boolean {
    return !NO_PREVIEW_IMAGE_EXTENSIONS.includes((type || '').toLowerCase());
}

export function isImageType(type: string): boolean {
    const ext = type.toLowerCase();
    return IMAGE_EXTENSIONS.includes(ext || "");
}

export function purifyText(text: string): string {
    return text.replace(/[\u0300-\u036f\u0483-\u0489\u1ab0-\u1aff\u1dc0-\u1dff\ufe20-\ufe2f]/g, '');
}

export function purifyTextStrict(text: string): string {
    return text.replace(/[^a-zA-Z0-9-_ ]/g, '');
}

export default supportedLocales;
