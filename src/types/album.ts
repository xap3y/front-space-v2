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
    portalUrl: string;
    rawUrl: string;
    shortUrl?: string | null;
    posterUrl?: string | null;
};

export type AlbumView = {
    uniqueId: string;
    name: string;
    description?: string | null;
    passwordProtected: boolean;
    canEdit: boolean;
    createdAt: string;
    updatedAt: string;
    ownerName: string;
    ownerAvatar?: string | null;
    items: AlbumItem[];
    /** Present only for the album owner. */
    viewCount?: number | null;
};
