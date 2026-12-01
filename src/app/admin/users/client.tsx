"use client";
import { SelectControl } from "@/components/ui/SelectControl";

import Surface from "@/components/ui/Surface";

import { NativeButton } from "@/components/ui/NativeButton";
import { Checkbox } from "@/components/ui";


import ResourceList from "@/components/ui/ResourceList";
import Pagination from "@/components/ui/Pagination";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { UserObj } from "@/types/user";
import { getUserRoleBadge, infoToast, okToast, errorToast } from "@/lib/client";
import MainStringInput from "@/components/MainStringInput";
import LayoutModeSwitch, {useLayoutMode} from "@/components/LayoutModeSwitch";
import { updateUser, deleteUser, rotateUserApiKey, createAdminUser, getAdminUserTwoFactorStatus, removeAdminUserTwoFactor } from "@/lib/apiPoster";
import {FaBan, FaRegUserCircle, FaEye, FaEyeSlash, FaKey, FaRegTrashAlt} from "react-icons/fa";
import {MdAlternateEmail, MdEmail} from "react-icons/md";
import {FaArrowDown, FaArrowRight, FaIdCardClip, FaPencil, FaChevronLeft, FaChevronRight} from "react-icons/fa6";
import { IoIdCardSharp } from "react-icons/io5";
import {RiLockPasswordLine} from "react-icons/ri";
import {IoIosArrowDown} from "react-icons/io";
import {useUser} from "@/hooks/useUser";
import HoverDiv from "@/components/HoverDiv";
import {FaShieldHalved} from "react-icons/fa6";

const ALL_ROLES = ["OWNER", "ADMIN", "MODERATOR", "USER", "TESTER", "GUEST", "BANNED", "DELETED"] as const;

type SortMode =
    | "created_desc"
    | "created_asc"
    | "username_asc"
    | "username_desc"
    | "uid_asc"
    | "uid_desc";

type ModalType = "email" | "avatar" | "username" | "role" | "password" | "apiKey" | "delete" | null;

function formatDate(iso?: string | null) {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString();
}

function formatBytes(n?: number | null) {
    if (n === undefined || n === null || Number.isNaN(n)) return "—";
    const units = ["B", "KB", "MB", "GB", "TB"];
    let v = n;
    let i = 0;
    while (v >= 1024 && i < units.length - 1) {
        v /= 1024;
        i++;
    }
    return `${v.toFixed(i === 0 ? 0 : 2)} ${units[i]}`;
}

function parseDateMs(iso?: string | null) {
    if (!iso) return null;
    const t = new Date(iso).getTime();
    return Number.isNaN(t) ? null : t;
}

function Avatar({ src, username }: { src: string | null | undefined; username: string }) {
    if (!src) {
        return (
            <div className="h-10 w-10 rounded-lg bg-white/10 border border-white/10 flex items-center justify-center text-xs text-gray-300">
                {username?.slice?.(0, 2)?.toUpperCase?.() ?? "U"}
            </div>
        );
    }
    // eslint-disable-next-line @next/next/no-img-element
    return (
        <img
            src={src}
            alt={username}
            className="h-10 w-10 rounded-lg border border-white/10 object-cover"
        />
    );
}

function ActionButton({
                          children,
                          variant = "default",
                          onClick,
                          disabled,
                          title,
                      }: {
    children: React.ReactNode;
    variant?: "default" | "danger" | "verydanger";
    onClick: () => void;
    disabled?: boolean;
    title?: string;
}) {
    const styles =
        variant === "danger"
            ? "border-2 border-red-500/40 hover:border-red-500 hover:in-shadow bg-red-600/10 text-red-500"
            : variant === "verydanger"
                ? "border-2 border-red-500/40 hover:border-red-500 hover:in-shadow bg-red-800/20 text-red-500"
                : "border-2 border-zinc-800 hover:border-zinc-700 hover:in-shadow bg-primary1 text-gray-200";
    return (
        <NativeButton
            title={title}
            disabled={disabled}
            onClick={onClick}
            className={`px-3 py-2 rounded-lg text-sm border-2 transition-all duration-200 disabled:opacity-50 flex items-center justify-center gap-2 ${styles}`}
        >
            {children}
        </NativeButton>
    );
}

export default function UsersClient({
    initialUsers,
    initialError = "",
    totalCount,
    fetchedAt,
}: {
    initialUsers: UserObj[];
    initialError?: string;
    totalCount: number;
    fetchedAt?: string;
}) {
    const router = useRouter();
    const {user: actor} = useUser();
    const [layoutMode, setLayoutMode] = useLayoutMode("admin-users-layout");

    const [error, setError] = useState(initialError);
    const [search, setSearch] = useState("");
    const [roleFilter, setRoleFilter] = useState("");
    const [sort, setSort] = useState<SortMode>("created_desc");

    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);

    const [openUid, setOpenUid] = useState<number | null>(null);
    const [emailReveal, setEmailReveal] = useState<Record<number, boolean>>({});
    const [twoFactorEnabled, setTwoFactorEnabled] = useState<Record<number, boolean | undefined>>({});

    const [modal, setModal] = useState<{
        type: ModalType;
        uid: number | null;
        value: string;
        loading: boolean;
        requirePasswordChange?: boolean;
        initialRequirePasswordChange?: boolean;
        requireTwoFactorSetup?: boolean;
        initialRequireTwoFactorSetup?: boolean;
    }>({ type: null, uid: null, value: "", loading: false });

    // User Creation states
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
    const [createUsername, setCreateUsername] = useState("");
    const [createEmail, setCreateEmail] = useState("");
    const [createPassword, setCreatePassword] = useState("");
    const [createVerified, setCreateVerified] = useState(true);
    const [creatingUser, setCreatingUser] = useState(false);

    // Close modals on Escape key
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                if (modal.type) closeModal();
                if (isCreateModalOpen && !creatingUser) {
                    setIsCreateModalOpen(false);
                    setCreateUsername("");
                    setCreateEmail("");
                    setCreatePassword("");
                    setCreateVerified(true);
                }
            }
        };
        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [modal.type, isCreateModalOpen, creatingUser]);

    const roleOptions = ALL_ROLES;

    useEffect(() => {
        if (openUid === null || twoFactorEnabled[openUid] !== undefined) return;
        getAdminUserTwoFactorStatus(openUid).then((res) => {
            if (!res.error && res.message && typeof res.message === "object") {
                setTwoFactorEnabled(prev => ({...prev, [openUid]: Boolean((res.message as any).enabled)}));
            }
        });
    }, [openUid, twoFactorEnabled]);

    const handleRemoveTwoFactor = async (uid: number, username: string) => {
        if (!confirm(`Remove two-factor authentication from ${username} (#${uid})? The user will be able to log in using only their password.`)) return;
        const res = await removeAdminUserTwoFactor(uid);
        if (res.error) return errorToast(String(res.message || "Failed to remove 2FA"));
        setTwoFactorEnabled(prev => ({...prev, [uid]: false}));
        okToast("Two-factor authentication removed");
    };

    const filteredSorted = useMemo(() => {
        const q = search.trim().toLowerCase();

        let list = initialUsers;

        if (q) {
            list = list.filter((u) => {
                const uname = String(u.username ?? "").toLowerCase();
                const uid = String(u.uid ?? "");
                const role = String(u.role ?? "").toLowerCase();
                const invitor = String(u.invitor?.username ?? "").toLowerCase();
                return (
                    uname.includes(q) ||
                    uid.includes(q) ||
                    role.includes(q) ||
                    invitor.includes(q)
                );
            });
        }

        if (roleFilter) {
            list = list.filter((u) => u.role === roleFilter);
        }

        const sorted = [...list].sort((a, b) => {
            const aCreated = parseDateMs(a.createdAt) ?? -Infinity;
            const bCreated = parseDateMs(b.createdAt) ?? -Infinity;

            switch (sort) {
                case "created_desc":
                    return bCreated - aCreated;
                case "created_asc":
                    return aCreated - bCreated;
                case "username_asc":
                    return a.username.localeCompare(b.username);
                case "username_desc":
                    return b.username.localeCompare(a.username);
                case "uid_asc":
                    return a.uid - b.uid;
                case "uid_desc":
                    return b.uid - a.uid;
                default:
                    return 0;
            }
        });

        return sorted;
    }, [initialUsers, search, sort, roleFilter]);

    const totalFiltered = filteredSorted.length;
    const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize));

    const pageUsers = useMemo(() => {
        const start = (page - 1) * pageSize;
        return filteredSorted.slice(start, start + pageSize);
    }, [filteredSorted, page, pageSize]);

    const handleBanToggle = async (uid: number, currentRole: string) => {
        const nextRole = currentRole === "BANNED" ? "USER" : "BANNED";
        infoToast(currentRole === "BANNED" ? "Unbanning user..." : "Banning user...");
        try {
            const res = await updateUser(uid, { role: nextRole });
            if (res.error) {
                errorToast(res.message || "Failed to update user role");
            } else {
                setError("");
                okToast(currentRole === "BANNED" ? "User unbanned successfully" : "User banned successfully");
                router.refresh();
            }
        } catch (err: any) {
            errorToast(err.message || "An error occurred");
        }
    };

    const openModal = (type: ModalType, uid: number, preset = "") => {
        setModal({ type, uid, value: preset, loading: false });
    };

    const openPasswordModal = (user: UserObj) => {
        const required = user.passwordChangeRequired === true;
        const twoFactorRequired = user.twoFactorSetupRequired === true;
        setModal({
            type: "password", uid: user.uid, value: "", loading: false,
            requirePasswordChange: required, initialRequirePasswordChange: required,
            requireTwoFactorSetup: twoFactorRequired, initialRequireTwoFactorSetup: twoFactorRequired,
        });
    };

    const requirementsChanged = modal.type === "password" && (
        modal.requirePasswordChange !== modal.initialRequirePasswordChange
        || modal.requireTwoFactorSetup !== modal.initialRequireTwoFactorSetup
    );
    const canSubmitModal = modal.type === "password"
        ? modal.value.trim().length > 0 || requirementsChanged
        : modal.value.trim().length > 0;
    const modalUserHasTwoFactor = modal.uid !== null && twoFactorEnabled[modal.uid] === true;

    const closeModal = () => setModal({ type: null, uid: null, value: "", loading: false });

    const submitModal = async () => {
        if (!modal.type || !modal.uid) return;
        setModal((m) => ({ ...m, loading: true }));
        try {
            let res;
            if (modal.type === "email") {
                res = await updateUser(modal.uid, { email: modal.value });
            } else if (modal.type === "avatar") {
                res = await updateUser(modal.uid, { avatar: modal.value });
            } else if (modal.type === "role") {
                res = await updateUser(modal.uid, { role: modal.value });
            } else if (modal.type === "password") {
                res = await updateUser(modal.uid, {
                    ...(modal.value ? { password: modal.value } : {}),
                    passwordChangeRequired: modal.requirePasswordChange === true,
                    twoFactorSetupRequired: modal.requireTwoFactorSetup === true,
                });
            } else if (modal.type === "username") {
                res = await updateUser(modal.uid, {username: modal.value.trim()});
            } else if (modal.type === "apiKey") {
                res = await rotateUserApiKey(modal.uid);
            } else if (modal.type === "delete") {
                res = await deleteUser(modal.uid);
            }

            if (res) {
                if (res.error) {
                    errorToast(res.message || "Failed to update user");
                } else {
                    setError("");
                    okToast(res.message || "User updated successfully");
                    router.refresh();
                    closeModal();
                }
            } else {
                errorToast("No response from server");
            }
        } catch (e) {
            setError((e as any)?.message ?? "Action failed");
            errorToast((e as any)?.message ?? "Action failed");
        } finally {
            setModal((m) => ({ ...m, loading: false }));
        }
    };

    const toggleEmail = (uid: number) =>
        setEmailReveal((prev) => ({ ...prev, [uid]: !prev[uid] }));

    const creatingUserRef = useRef(false);

    const handleCreateUserSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (creatingUserRef.current) return;
        if (!createUsername.trim() || !createEmail.trim() || !createPassword.trim()) {
            errorToast("Please fill all required fields!");
            return;
        }

        creatingUserRef.current = true;
        setCreatingUser(true);
        try {
            const res = await createAdminUser({
                username: createUsername.trim(),
                email: createEmail.trim(),
                password: createPassword,
                verified: createVerified
            });

            if (res.error) {
                errorToast(res.message || "Failed to create user");
            } else {
                okToast("User created successfully!");
                setIsCreateModalOpen(false);
                setCreateUsername("");
                setCreateEmail("");
                setCreatePassword("");
                setCreateVerified(true);
                router.refresh();
            }
        } catch (err: any) {
            errorToast(err?.message || "User creation failed");
        } finally {
            creatingUserRef.current = false;
            setCreatingUser(false);
        }
    };

    return (
        <div className="flex flex-col gap-4">
            <Surface className="box-primary p-4">
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                    <div>
                        <h1 className="text-xl font-semibold">Users</h1>
                        <p className="text-sm text-gray-300 mt-1">
                            Total users: <span className="text-white">{totalCount}</span>
                            {fetchedAt ? (
                                <span className="text-gray-400"> · fetched {formatDate(fetchedAt)}</span>
                            ) : null}
                        </p>
                    </div>

                    <div className="flex gap-2">
                        <LayoutModeSwitch value={layoutMode} onChange={setLayoutMode}/>
                        <NativeButton
                            onClick={() => setIsCreateModalOpen(true)}
                            className="px-4 py-2 rounded-lg text-sm border-2 border-emerald-600/40 hover:border-emerald-500 hover:in-shadow bg-primary1 text-emerald-300 font-medium transition-all duration-200"
                        >
                            New User
                        </NativeButton>
                        <NativeButton
                            onClick={() => router.refresh()}
                            className="px-4 py-2 rounded-lg text-sm border-2 border-zinc-800 hover:border-zinc-700 hover:in-shadow bg-primary1 text-gray-200 font-medium transition-all duration-200"
                        >
                            Refresh
                        </NativeButton>
                    </div>
                </div>

                {error ? (
                    <div className="mt-4 text-sm text-red-300 border border-red-500/20 bg-red-600/10 rounded-lg p-3">
                        {error}
                    </div>
                ) : null}
            </Surface>

            {/* Compact Filters Panel */}
            <Surface className="box-primary p-3 flex flex-wrap items-center gap-3 text-xs mt-4">
                <MainStringInput
                    type="text"
                    placeholder="Search username / uid / invitor..."
                    value={search}
                    onChange={(value) => { setSearch(value); setPage(1); }}
                    className="w-56 rounded border-zinc-800 bg-primary1"
                    inputClassName="px-2.5 py-1.5 text-xs"
                />

                <SelectControl
                    className="rounded border-2 border-zinc-800 bg-primary1 px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-zinc-700"
                    value={roleFilter}
                    onChange={(e) => { setRoleFilter(e.target.value); setPage(1); }}
                    title="Filter by role"
                >
                    <option value="">All roles</option>
                    {roleOptions.map((r) => (
                        <option key={r} value={r}>{r}</option>
                    ))}
                </SelectControl>

                <SelectControl
                    className="rounded border-2 border-zinc-800 bg-primary1 px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-zinc-700"
                    value={sort}
                    onChange={(e) => setSort(e.target.value as SortMode)}
                    title="Sort users"
                >
                    <option value="created_desc">Created: newest</option>
                    <option value="created_asc">Created: oldest</option>
                    <option value="username_asc">Username: A → Z</option>
                    <option value="username_desc">Username: Z → A</option>
                    <option value="uid_desc">UID: high → low</option>
                    <option value="uid_asc">UID: low → high</option>
                </SelectControl>

                <div className="flex gap-1.5 ml-auto">
                    <NativeButton
                        onClick={() => { setSearch(""); setRoleFilter(""); setSort("created_desc"); setPage(1); }}
                        className="px-3 py-1.5 rounded-lg border-2 border-zinc-800 hover:border-zinc-700 hover:in-shadow bg-primary1 text-xs font-medium text-gray-200 transition-all duration-200"
                    >
                        Reset
                    </NativeButton>
                    <NativeButton
                        onClick={() => router.refresh()}
                        className="px-3 py-1.5 rounded-lg border-2 border-zinc-800 hover:border-zinc-700 hover:in-shadow bg-primary1 text-xs font-medium text-gray-200 transition-all duration-200"
                    >
                        Refresh
                    </NativeButton>
                </div>
            </Surface>

            {/* List */}
            <ResourceList className={`flex flex-col box-primary mt-4 ${layoutMode === "compact" ? "p-2" : "p-3 md:p-4"}`}>
                <div className={`grid ${layoutMode === "compact" ? "gap-1.5" : "mt-2 gap-3"}`}>
                    {pageUsers.map((u) => {
                        const isOpen = openUid === u.uid;
                        const emailShown = emailReveal[u.uid] ?? false;
                        return (
                            <Surface
                                key={u.uid}
                                className={`rounded-xl box-primary shadow-sm shadow-black/30 ${layoutMode === "compact" ? "p-2" : "p-3"}`}
                            >
                                <NativeButton
                                    layout="row"
                                    className="w-full text-left"
                                    onClick={() => {
                                        const next = isOpen ? null : u.uid;
                                        setOpenUid(next);
                                    }}
                                >
                                    <div className="flex items-center gap-3">
                                        <Avatar src={u.avatar} username={u.username} />
                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-white font-semibold truncate">
                          {u.username} <span className="text-gray-400 font-normal">(#{u.uid})</span>
                        </span>
                                                {getUserRoleBadge(u.role as any, { size: "sm" })}
                                                {u.passwordChangeRequired && (
                                                    <span className="rounded-md border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
                                                        Password change pending
                                                    </span>
                                                )}
                                                {u.twoFactorSetupRequired && (
                                                    <span className="rounded-md border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
                                                        2FA setup pending
                                                    </span>
                                                )}
                                            </div>
                                            <div className={`text-xs text-gray-400 flex flex-wrap gap-2 items-center ${layoutMode === "compact" ? "mt-0" : "mt-1"}`}>
                                                <span>Created: {formatDate(u.createdAt)}</span>
                                                <span className="text-gray-500">•</span>
                                                <span>
                          Invited by: <span className="text-gray-200">{u.invitor?.username ?? "N/A"}</span>
                        </span>
                                                <span className="text-gray-500">•</span>
                                                <span className="flex items-center gap-1">
                          Email:
                          <span className={emailShown ? "text-gray-100" : "text-gray-300 blur-sm select-none"}>
                            {u.email ?? "—"}
                          </span>
                          <div
                              onClick={(e) => {
                                  e.stopPropagation();
                                  toggleEmail(u.uid);
                              }}
                              className="text-gray-300 hover:text-white transition"
                              aria-label={emailShown ? "Hide email" : "Show email"}
                          >
                            {emailShown ? <FaEyeSlash /> : <FaEye />}
                          </div>
                        </span>
                                            </div>
                                        </div>
                                        <div
                                            className={`text-gray-300 transition-transform duration-200 ${
                                                isOpen ? "rotate-180" : ""
                                            }`}
                                        >
                                            <IoIosArrowDown />
                                        </div>
                                    </div>
                                </NativeButton>

                                <div
                                    className={`overflow-hidden transition-[max-height,opacity] duration-300 ${
                                        isOpen ? "max-h-[480px] opacity-100" : "max-h-0 opacity-0"
                                    }`}
                                    aria-hidden={!isOpen}
                                >
                                    <div
                                        className={`mt-3 grid gap-3 lg:grid-cols-3 transition-opacity duration-300 ${
                                            isOpen ? "opacity-100" : "opacity-0 pointer-events-none select-none"
                                        }`}
                                    >
                                        <Surface className="rounded-lg border border-white/10 bg-black/20 p-3">
                                            <div className="text-xs text-gray-400">Total uploads</div>
                                            <div className="text-lg font-semibold mt-1">
                                                {u.stats?.totalUploads ?? "—"}
                                            </div>
                                            <div className="text-xs text-gray-400 mt-2">Storage used</div>
                                            <div className="text-sm text-gray-100">
                                                {formatBytes(u.stats?.storageUsed)}
                                            </div>
                                            <div className="text-xs text-gray-400 mt-2">Pastes created</div>
                                            <div className="text-sm text-gray-100">
                                                {u.stats?.pastesCreated ?? "—"}
                                            </div>
                                            <div className="text-xs text-gray-400 mt-2">URLs shortened</div>
                                            <div className="text-sm text-gray-100">
                                                {u.stats?.urlsShortened ?? "—"}
                                            </div>
                                        </Surface>

                                        <Surface className="rounded-lg border border-white/10 bg-black/20 p-3">
                                            <div className="text-xs text-gray-400">Invited by</div>
                                            <div className="mt-2">
                                                {u.invitor ? (
                                                    <div className="flex items-center gap-3">
                                                        <Avatar src={u.invitor.avatar} username={u.invitor.username} />
                                                        <div>
                                                            <div className="text-white font-medium">
                                                                {u.invitor.username}{" "}
                                                                <span className="text-gray-400 font-normal">(#{u.invitor.uid})</span>
                                                            </div>
                                                            <div className="mt-1">
                                                                {getUserRoleBadge(u.invitor.role as any, { size: "xs" })}
                                                            </div>
                                                        </div>
                                                    </div>
                                                ) : (
                                                    <div className="text-gray-500">N/A</div>
                                                )}
                                            </div>
                                            <div className="mt-4 text-xs text-gray-400">Email</div>
                                            <div className="text-sm text-gray-100 break-words">
                                                {u.email ?? "—"}
                                            </div>
                                        </Surface>

                                        <Surface className="rounded-lg border border-white/10 bg-black/20 p-3">
                                            <div className="text-xs text-gray-400">Actions</div>
                                            <div className="mt-2 flex flex-wrap gap-2">
                                                {u.role == "BANNED" ? (
                                                    <ActionButton variant="danger" onClick={() => handleBanToggle(u.uid, u.role)}>
                                                        <FaBan />
                                                        UnBan
                                                    </ActionButton>
                                                ) : (
                                                    <ActionButton variant="danger" onClick={() => handleBanToggle(u.uid, u.role)}>
                                                        <FaBan />
                                                        Ban
                                                    </ActionButton>
                                                )}

                                                <ActionButton variant="verydanger" onClick={() => openModal("delete", u.uid, u.username)}>
                                                    <FaRegTrashAlt />
                                                    Delete
                                                </ActionButton>

                                                <ActionButton onClick={() => openModal("email", u.uid, u.email ?? "")}>
                                                    <MdAlternateEmail />
                                                    Update email
                                                </ActionButton>
                                                <ActionButton onClick={() => openModal("avatar", u.uid, u.avatar ?? "")}>
                                                    <FaRegUserCircle />
                                                    Update profile pic
                                                </ActionButton>
                                                <ActionButton onClick={() => openModal("username", u.uid, u.username)}>
                                                    <FaPencil />
                                                    Rename
                                                </ActionButton>
                                                {actor?.role === "OWNER" && (
                                                    <>
                                                        <ActionButton onClick={() => openModal("role", u.uid, u.role)}>
                                                            <FaIdCardClip />
                                                            Change role
                                                        </ActionButton>
                                                        {u.role !== "OWNER" && (
                                                            <HoverDiv
                                                                type="INFO"
                                                                icon={<FaShieldHalved />}
                                                                className="px-3 py-2 text-sm rounded-lg"
                                                                onClick={() => router.push(`/admin/permissions?user=${u.uid}`)}
                                                            >
                                                                Permissions
                                                            </HoverDiv>
                                                        )}
                                                    </>
                                                )}
                                                <ActionButton onClick={() => openModal("apiKey", u.uid, u.username)}>
                                                    <FaKey />
                                                    Change API Key
                                                </ActionButton>
                                                <ActionButton onClick={() => openPasswordModal(u)}>
                                                    <RiLockPasswordLine />
                                                    Password &amp; security
                                                </ActionButton>
                                                {twoFactorEnabled[u.uid] === true && (
                                                    <ActionButton variant="danger" onClick={() => handleRemoveTwoFactor(u.uid, u.username)}>
                                                        <FaKey />
                                                        Remove 2FA
                                                    </ActionButton>
                                                )}
                                                <ActionButton onClick={() => router.push("/admin/logs?user=" + u.username)}>
                                                    Display logs
                                                    <FaArrowRight />
                                                </ActionButton>
                                            </div>
                                        </Surface>
                                    </div>
                                </div>
                            </Surface>
                        );
                    })}

                    {pageUsers.length === 0 ? (
                        <div className="text-center text-gray-400 py-8">No users found.</div>
                    ) : null}
                </div>

                {/* Pagination Footer */}
                <Pagination
                            page={page}
                            pages={totalPages}
                            onChange={setPage}
                            pageSize={pageSize}
                            pageSizes={[10, 25, 50, 100]}
                            onPageSizeChange={(size) => {
                                setPageSize(size);
                                setPage(1);
                            }}
                        />
            </ResourceList>

            {modal.type ? (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm cursor-pointer"
                    onClick={closeModal}
                >
                    <Surface
                        className="w-full max-w-md bg-primary1 border-2 border-zinc-800 rounded-2xl p-5 shadow-2xl cursor-default"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-center justify-between pb-3 border-b border-zinc-800">
                            <h2 className="text-base font-semibold text-white">
                                {modal.type === "email"
                                    ? "Update email"
                                    : modal.type === "avatar"
                                        ? "Update profile picture URL"
                                        : modal.type === "apiKey"
                                            ? "Rotate API key"
                                            : modal.type === "delete"
                                                ? "Delete user"
                                        : modal.type === "username"
                                            ? "Rename user"
                                            : modal.type === "password"
                                                ? "Password & security"
                                                : "Change role"}
                            </h2>
                            <NativeButton
                                className="text-gray-400 hover:text-white transition-colors"
                                onClick={closeModal}
                                disabled={modal.loading}
                            >
                                ✕
                            </NativeButton>
                        </div>

                        <div className="mt-4">
                            {modal.type === "apiKey" || modal.type === "delete" ? (
                                <div className={`rounded-xl border p-4 text-sm ${modal.type === "delete" ? "border-red-500/30 bg-red-500/10 text-red-200" : "border-amber-500/30 bg-amber-500/10 text-amber-100"}`}>
                                    {modal.type === "delete" ? <>Permanently delete <strong>{modal.value}</strong>? This action cannot be undone.</> : <>Generate a new API key for <strong>{modal.value}</strong>? Their current key will stop working immediately.</>}
                                </div>
                            ) : modal.type === "role" ? (
                                <SelectControl
                                    className="rounded-lg border-2 border-zinc-800 bg-primary1 p-2 text-sm text-white w-full focus:outline-none"
                                    value={modal.value}
                                    onChange={(e) => setModal((m) => ({ ...m, value: e.target.value }))}
                                    disabled={modal.loading}
                                >
                                    {roleOptions.map((r) => (
                                        <option key={r} value={r}>
                                            {r}
                                        </option>
                                    ))}
                                </SelectControl>
                            ) : (
                                <MainStringInput
                                    className="p-2 border-2 border-zinc-800 rounded-lg bg-primary1 text-sm text-white w-full focus:outline-none"
                                    type={modal.type === "password" ? "password" : "text"}
                                    placeholder={
                                        modal.type === "email"
                                            ? "user@example.com"
                                            : modal.type === "avatar"
                                                ? "https://..."
                                                : modal.type === "password"
                                                    ? "New password"
                                                    : "New username"
                                    }
                                    value={modal.value}
                                    onChange={(e) => setModal((m) => ({ ...m, value: e }))}
                                    disabled={modal.loading}
                                />
                            )}
                            {modal.type === "password" && (
                                <div className="mt-3 space-y-1.5">
                                    <Checkbox
                                        label="Require password change at next sign-in"
                                        checked={modal.requirePasswordChange === true}
                                        onChange={(checked) => setModal((m) => ({ ...m, requirePasswordChange: checked }))}
                                        disabled={modal.loading}
                                    />
                                    <Checkbox
                                        label={modalUserHasTwoFactor ? "Require 2FA setup (already enabled)" : "Require 2FA setup at next sign-in"}
                                        checked={modal.requireTwoFactorSetup === true && !modalUserHasTwoFactor}
                                        onChange={(checked) => setModal((m) => ({ ...m, requireTwoFactorSetup: checked }))}
                                        disabled={modal.loading || modalUserHasTwoFactor}
                                    />
                                    <p className="text-[11px] text-gray-500">
                                        Leave the password empty to only change these settings. The user can&apos;t use the app until they finish every required step.
                                    </p>
                                </div>
                            )}
                        </div>

                        <div className="mt-4 flex justify-end gap-2">
                            <NativeButton
                                className="px-3 py-2 rounded-lg text-sm border-2 border-zinc-800 hover:border-zinc-700 bg-primary1 hover:bg-secondary text-gray-300 transition-all duration-200"
                                onClick={closeModal}
                                disabled={modal.loading}
                            >
                                Cancel
                            </NativeButton>
                            <NativeButton
                                className="px-3 py-2 rounded-lg text-sm border-2 border-zinc-800 hover:border-zinc-700 bg-primary1 hover:bg-secondary text-white font-medium transition-all duration-200 disabled:opacity-50"
                                onClick={submitModal}
                                disabled={modal.loading || !canSubmitModal}
                            >
                                {modal.loading ? "Working..." : modal.type === "delete" ? "Delete user" : modal.type === "apiKey" ? "Rotate key" : "Save"}
                            </NativeButton>
                        </div>
                    </Surface>
                </div>
            ) : null}

            {/* Create User Modal */}
            {isCreateModalOpen && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-fade-in cursor-pointer"
                    onClick={() => { if (!creatingUser) { setIsCreateModalOpen(false); setCreateUsername(""); setCreateEmail(""); setCreatePassword(""); setCreateVerified(true); } }}
                >
                    <Surface
                        className="w-full max-w-md bg-primary1 border-2 border-zinc-800 rounded-2xl shadow-2xl overflow-hidden cursor-default"
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* Header */}
                        <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-800">
                            <div>
                                <h2 className="text-base font-semibold text-white">Create User</h2>
                                <p className="text-[11px] text-gray-500 mt-0.5">Add a new account to the system</p>
                            </div>
                            <NativeButton
                                onClick={() => { if (!creatingUser) { setIsCreateModalOpen(false); setCreateUsername(""); setCreateEmail(""); setCreatePassword(""); setCreateVerified(true); } }}
                                className="w-7 h-7 flex items-center justify-center rounded-md text-gray-500 hover:text-white hover:bg-white/10 transition-colors text-sm"
                                disabled={creatingUser}
                            >
                                ✕
                            </NativeButton>
                        </div>

                        <form onSubmit={handleCreateUserSubmit} className="p-5 space-y-4">
                            {/* Username + Email side by side */}
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-[11px] font-medium text-gray-500 mb-1.5 uppercase tracking-wide">Username <span className="text-red-500">*</span></label>
                                    <MainStringInput
                                        type="text"
                                        placeholder="e.g. john_doe"
                                        value={createUsername}
                                        onChange={(value) => setCreateUsername(value)}
                                        className="w-full rounded-lg border-zinc-800 bg-primary3"
                                        inputClassName="px-3 py-2.5 text-sm"
                                        required
                                        disabled={creatingUser}
                                    />
                                </div>
                                <div>
                                    <label className="block text-[11px] font-medium text-gray-500 mb-1.5 uppercase tracking-wide">Email <span className="text-red-500">*</span></label>
                                    <MainStringInput
                                        type="email"
                                        placeholder="user@example.com"
                                        value={createEmail}
                                        onChange={(value) => setCreateEmail(value)}
                                        className="w-full rounded-lg border-zinc-800 bg-primary3"
                                        inputClassName="px-3 py-2.5 text-sm"
                                        required
                                        disabled={creatingUser}
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="block text-[11px] font-medium text-gray-500 mb-1.5 uppercase tracking-wide">Password <span className="text-red-500">*</span></label>
                                <MainStringInput
                                    type="password"
                                    placeholder="Enter password..."
                                    value={createPassword}
                                    onChange={(value) => setCreatePassword(value)}
                                    className="w-full rounded-lg border-zinc-800 bg-primary3"
                                    inputClassName="px-3 py-2.5 text-sm"
                                    required
                                    disabled={creatingUser}
                                />
                            </div>

                            {/* Verification toggle */}
                            <div
                                className={`flex items-center justify-between px-4 py-3 rounded-xl border-2 cursor-pointer transition-all duration-200 ${
                                    createVerified
                                        ? "border-emerald-500/40 bg-emerald-500/5"
                                        : "border-zinc-800 bg-white/[0.02]"
                                }`}
                                onClick={() => !creatingUser && setCreateVerified(!createVerified)}
                            >
                                <div className="flex items-center gap-3">
                                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${createVerified ? "bg-emerald-500/20" : "bg-white/5"}`}>
                                        {createVerified ? (
                                            <svg className="w-4 h-4 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                                            </svg>
                                        ) : (
                                            <svg className="w-4 h-4 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                                            </svg>
                                        )}
                                    </div>
                                    <div>
                                        <div className={`text-sm font-medium ${createVerified ? "text-emerald-300" : "text-gray-300"}`}>
                                            {createVerified ? "Verified (ACTIVE)" : "Unverified (WAITING_VERIFICATION)"}
                                        </div>
                                        <div className="text-[11px] text-gray-600 mt-0.5">
                                            {createVerified ? "Account is immediately active" : "User must verify email first"}
                                        </div>
                                    </div>
                                </div>
                                <NativeButton data-active={createVerified}
                                    type="button"
                                    onClick={(e) => { e.stopPropagation(); if (!creatingUser) setCreateVerified(!createVerified); }}
                                    className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                                        createVerified ? "bg-emerald-500" : "bg-white/10"
                                    }`}
                                    disabled={creatingUser}
                                >
                                    <span className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${createVerified ? "translate-x-4" : "translate-x-0"}`} />
                                </NativeButton>
                            </div>

                            <div className="flex justify-end gap-2 pt-1">
                                <NativeButton
                                    type="button"
                                    onClick={() => { setIsCreateModalOpen(false); setCreateUsername(""); setCreateEmail(""); setCreatePassword(""); setCreateVerified(true); }}
                                    className="px-4 py-2 rounded-lg text-sm border-2 border-zinc-800 hover:border-zinc-700 bg-primary1 hover:bg-secondary text-gray-400 hover:text-white transition-all duration-200"
                                    disabled={creatingUser}
                                >
                                    Cancel
                                </NativeButton>
                                <NativeButton variant="save"
                                    type="submit"
                                    className="px-4 py-2 rounded-lg text-sm bg-emerald-600 hover:bg-emerald-500 border-2 border-emerald-500/40 disabled:bg-emerald-900 disabled:text-emerald-700 text-white font-medium transition-all duration-200"
                                    disabled={creatingUser || !createUsername.trim() || !createEmail.trim() || !createPassword.trim()}
                                >
                                    {creatingUser ? "Creating…" : "Create User"}
                                </NativeButton>
                            </div>
                        </form>
                    </Surface>
                </div>
            )}
        </div>
    );
}
