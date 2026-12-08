export type AlbumSummary = {
    uniqueId: string;
    name: string;
    description?: string | null;
    passwordProtected: boolean;
    itemCount: number;
    coverUrl?: string | null;
    coverType?: string | null;
    createdAt: string;
    updatedAt: string;
    /** Visits by people other than the owner; only returned to the owner. */
    viewCount: number;
    /** Anyone with the link (and password) can upload files into the album. */
    anonymousUpload: boolean;
    /** Visitors don't see who created the album or who uploaded its files. */
    hideUploaders: boolean;
};

export type AlbumViewLog = {
    id: number;
    time: string;
    viewer: {uid: number; username: string; avatar?: string | null} | null;
    /** Set when a single item was opened in the album viewer. */
    mediaId?: string | null;
    ip?: string | null;
    userAgent?: string | null;
};

export type AlbumItem = {
    uniqueId: string;
    type: string;
    description?: string | null;
    size: number;
    uploadedAt: string;
    locked: boolean;
    portalUrl: string | null;
    rawUrl: string;
    shortUrl?: string | null;
    posterUrl?: string | null;
    /** GALLERY: added from the owner's uploads. UPLOAD: uploaded straight into the album (no portal page). */
    source: "GALLERY" | "UPLOAD";
    /** Small JPEG for the grid; only for album uploads. */
    thumbUrl?: string | null;
    /** Screen-sized JPEG for the viewer; only for album uploads. */
    previewUrl?: string | null;
    width?: number | null;
    height?: number | null;
    originalName?: string | null;
    uploaderName?: string | null;
    /** MEDIA: photo or video shown in the grid. FILE: any other file, download only (no rawUrl). */
    kind: "MEDIA" | "FILE";
    /** When it was taken, or else uploaded; the album is sorted by it. */
    date?: string | null;
};

export type ZipStatus = "EMPTY" | "PENDING" | "BUILDING" | "READY" | "FAILED";

export type ZipState = {
    status: ZipStatus;
    size?: number | null;
    itemCount?: number | null;
    builtAt?: string | null;
    progressDone?: number | null;
    progressTotal?: number | null;
};

export type ZipDownload = {
    zip: ZipState;
    url?: string | null;
};

export type UploadInit = {
    fileId: string;
    uploadUrl: string;
    method: "PUT";
    contentType: string;
};

export type AlbumView = {
    uniqueId: string;
    name: string;
    description?: string | null;
    passwordProtected: boolean;
    canEdit: boolean;
    createdAt: string;
    updatedAt: string;
    /** Null for visitors of an album that hides its uploaders. */
    ownerName?: string | null;
    ownerAvatar?: string | null;
    items: AlbumItem[];
    /** Present only for the album owner. */
    viewCount?: number | null;
    anonymousUpload: boolean;
    hideUploaders: boolean;
    /** The viewer may upload files: the owner, or anyone when guest uploads are on. */
    canUpload: boolean;
    maxUploadBytes: number;
    zip: ZipState;
};
