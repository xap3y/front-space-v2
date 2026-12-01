import type {UserObj} from "@/types/user";

export const PASSWORD_CHANGE_PATH = "/login/change-password";
export const TWO_FACTOR_SETUP_PATH = "/login/setup-2fa";

/**
 * The next administrator-required security step for this user, or null when nothing is pending.
 * A required password change always comes before a required 2FA setup.
 */
export function pendingSecurityPath(user: Pick<UserObj, "passwordChangeRequired" | "twoFactorSetupRequired"> | null | undefined): string | null {
    if (user?.passwordChangeRequired) return PASSWORD_CHANGE_PATH;
    if (user?.twoFactorSetupRequired) return TWO_FACTOR_SETUP_PATH;
    return null;
}
