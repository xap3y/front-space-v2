import type {AlbumItem, AlbumSummary} from "@/types/album";
import type {RoleType, UserInvitor, UserSocials} from "@/types/user";

/** Profile fields safe to show anyone (`/v1/user/profile/{id}`). */
export type PublicUser = {
    uid: number;
    username: string;
    role: RoleType;
    avatar?: string | null;
    createdAt: string;
    invitor?: UserInvitor | null;
    socials?: UserSocials | null;
    publicProfile?: boolean;
};

/** Data for the public page `/u/{username}`. Album cards carry no visit count. */
export type PublicGallery = {
    profile: PublicUser;
    bio?: string | null;
    albums: AlbumSummary[];
    media: AlbumItem[];
};

/** The owner's own settings for the public profile. */
export type ProfileGallerySettings = {
    enabled: boolean;
    bio?: string | null;
    albumIds: string[];
    media: AlbumItem[];
};
