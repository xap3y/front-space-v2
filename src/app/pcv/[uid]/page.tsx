'use client';
import { SelectControl } from "@/components/ui/SelectControl";

import Surface from "@/components/ui/Surface";
import {DeleteButton} from "@/components/HoverDiv";

import { NativeButton, NativeDeleteButton } from "@/components/ui/NativeButton";
import { SelectionInput } from "@/components/ui/SelectionInput";


import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { pcvAxios as axios, pcvFetch as fetch } from "@/lib/pcvDevice";
import { useParams, useRouter } from "next/navigation";
import { getApiUrl } from "@/lib/core";
import { errorToast, infoToast, copyToClipboard, okToast, secondsToHuman, isValidDurationExpr } from "@/lib/client";
import { LoadingDot } from "@/components/GlobalComponents";
import { ActiveVIP, ApiPayload, Code, Kit, PausedVIP, VIPPackage } from "@/types/playcore";
import { Callback, usePCVRealtime } from "@/hooks/usePCVRealtime";
import { Panel } from "@/components/pcv/Panel";
import { SectionSkeleton } from "@/components/pcv/SectionSkeleton";
import { McText } from "@/components/pcv/McText";
import { IoMdClipboard } from "react-icons/io";
import { FaTrashCan, FaPen } from "react-icons/fa6";
import { IoEllipsisHorizontal, IoMail } from "react-icons/io5";
import { SlideOver } from "@/components/pcv/SlideOver";
import { SearchInput } from "@/components/pcv/SearchInput";
import { SegmentedFilter } from "@/components/pcv/SegmentedFilter";
import { toast, Id } from "react-toastify";
import {tryParseDurationToSeconds} from "@/lib/pcv";
import { KitsEditor } from "@/components/pcv/KitsEditor";
import MainStringInput from "@/components/MainStringInput";
import HoverDiv from "@/components/HoverDiv";
import { FaChevronDown, FaChevronUp } from "react-icons/fa6";
import { LuClock3, LuInfinity, LuRefreshCw, LuShield, LuPlus, LuKeyRound, LuPackage } from "react-icons/lu";

const AVATAR_URL = (name: string, size: number = 48) => `https://mineskin.eu/helm/${name}/${size}`;

function clsx(...arr: Array<string | false | null | undefined>) {
    return arr.filter(Boolean).join(" ");
}

type CodeTypeFilter = "BOTH" | "VIP" | "KIT";

// Local validator that also accepts days (d) in addition to h/m/s, order: d h m s
function isValidDurationExprWithDays(expr: string): boolean {
    if (!expr) return false;
    const s = expr.trim();
    const re = /^[+-]?\s*(?:(\d+)\s*d)?\s*(?:(\d+)\s*h)?\s*(?:(\d+)\s*m)?\s*(?:(\d+)\s*s)?\s*$/i;
    const m = s.match(re);
    if (!m) return false;
    const hasAny = (m[1] && m[1] !== "0") || (m[2] && m[2] !== "0") || (m[3] && m[3] !== "0") || (m[4] && m[4] !== "0");
    return !!hasAny;
}

type NewModalType = "VIP" | "ACTIVE" | "CODE" | null;

export default function Page() {
    const { uid } = useParams<{ uid: string }>();
    const apiBase = getApiUrl();
    const [trustedDevice, setTrustedDevice] = useState(false);
    const [trustCommand, setTrustCommand] = useState("");
    const [trustError, setTrustError] = useState("");
    const [trustAttempt, setTrustAttempt] = useState(0);

    useEffect(() => {
        let cancelled = false;
        let timer: ReturnType<typeof setTimeout>;
        let expiresAt = Infinity;
        setTrustedDevice(false);
        setTrustError("");
        setTrustCommand("");
        const check = async (request: boolean) => {
            try {
                const response = await fetch(`${apiBase}/v1/pcv/editor/${uid}/device`, {
                    method: request ? "POST" : "GET",
                    cache: "no-store",
                });
                const data = await response.json();
                if (!response.ok || data.error) {
                    throw new Error(typeof data.message === "string" ? data.message : "Device confirmation failed");
                }
                if (cancelled) {
                    return;
                }
                if (data.message.trusted) {
                    setTrustedDevice(true);
                    return;
                }
                if (data.message.expiresAt) {
                    expiresAt = Date.parse(data.message.expiresAt);
                }
                if (Date.now() >= expiresAt) {
                    throw new Error("Confirmation expired. Request confirmation again.");
                }
                setTrustCommand(data.message.command || "");
                timer = setTimeout(() => check(false), 2000);
            } catch (error) {
                if (!cancelled) {
                    setTrustError(error instanceof Error ? error.message : "Device confirmation failed");
                }
            }
        };
        check(true);
        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    }, [apiBase, uid, trustAttempt]);

    const [loadingMain, setLoadingMain] = useState(true);
    const [loadingVip, setLoadingVip] = useState(false);
    const [apiError, setApiError] = useState(false);
    const [loadingCodes, setLoadingCodes] = useState(false);

    const [vipPackages, setVipPackages] = useState<VIPPackage[]>([]);
    const [activeVips, setActiveVips] = useState<ActiveVIP[]>([]);
    const [pausedVips, setPausedVips] = useState<PausedVIP[]>([]);
    const [groups, setGroups] = useState<string[]>([]);
    const [codes, setCodes] = useState<Code[]>([]);
    const [kits, setKits] = useState<Kit[]>([]);
    const [activeTab, setActiveTab] = useState<"VIP" | "KITS">("VIP");
    const [expandedPlayers, setExpandedPlayers] = useState<Set<string>>(new Set());
    const [activeSectionCollapsed, setActiveSectionCollapsed] = useState<boolean | null>(null);
    const isActiveSectionCollapsed = activeSectionCollapsed
        ?? activeVips.filter((vip) => vip.duration === 0 || vip.duration > 1).length >= 7;
    const [codesPage, setCodesPage] = useState(1);
    const pageSize = 100;

    // Search states
    const [searchActive, setSearchActive] = useState("");
    const [searchCodes, setSearchCodes] = useState("");
    const [codesTypeFilter, setCodesTypeFilter] = useState<CodeTypeFilter>("BOTH");
    const [codesUsedFilter, setCodesUsedFilter] = useState("ALL");
    const [codesEmailFilter, setCodesEmailFilter] = useState("ALL");
    const [codesPackageFilter, setCodesPackageFilter] = useState("");

    useEffect(() => {
        setCodesPage(1);
    }, [searchCodes, codesTypeFilter, codesUsedFilter, codesEmailFilter, codesPackageFilter]);

    // Editors
    const [editingActive, setEditingActive] = useState<ActiveVIP | null>(null);
    const [activeEditExpr, setActiveEditExpr] = useState<string>("");
    const activeExprValid = activeEditExpr.length > 0 && isValidDurationExprWithDays(activeEditExpr);
    const [editingQueued, setEditingQueued] = useState<PausedVIP | null>(null);
    const [queuedEditExpr, setQueuedEditExpr] = useState("");
    const queuedExprValid = queuedEditExpr.length > 0 && isValidDurationExprWithDays(queuedEditExpr);

    const [editingPackage, setEditingPackage] = useState<VIPPackage | null>(null);
    const [pkgGroup, setPkgGroup] = useState("");
    const [pkgPriority, setPkgPriority] = useState<number | "">("");
    const [pkgDisplayName, setPkgDisplayName] = useState("");
    const [pkgDuration, setPkgDuration] = useState<number | "">("");

    // New modal state (shared)
    const [newModalOpen, setNewModalOpen] = useState(false);
    const [newModalType, setNewModalType] = useState<NewModalType>(null);
    // VIP
    const [newPkgName, setNewPkgName] = useState("");
    const [newPkgDisplayName, setNewPkgDisplayName] = useState("");
    const [newPkgGroup, setNewPkgGroup] = useState("");
    const [newPkgPriority, setNewPkgPriority] = useState<number | "">("");
    const [newPkgDurationExpr, setNewPkgDurationExpr] = useState("");
    // ACTIVE
    const [newActivePlayer, setNewActivePlayer] = useState("");
    const [newActivePackage, setNewActivePackage] = useState("");
    const [newActiveDurationExpr, setNewActiveDurationExpr] = useState("");
    // CODE
    const [newCodeType, setNewCodeType] = useState<"VIP" | "KIT">("VIP");
    const [newCodeVip, setNewCodeVip] = useState("");
    const [newCodeDurationExpr, setNewCodeDurationExpr] = useState("");

    // toast id as ref to avoid race with WS
    const updatingToastRef = useRef<Id | null>(null);
    // reactive flag to disable buttons while an update is in-flight
    const [hasUpdatingToast, setHasUpdatingToast] = useState(false);

    const router = useRouter();

    const groupByPackage = useMemo(() => {
        const m = new Map<string, VIPPackage>();
        vipPackages.forEach((v) => m.set(v.name, v));
        return m;
    }, [vipPackages]);


    const filteredActiveVips = useMemo(() => {
        if (!searchActive.trim()) return activeVips.filter((active) => active.duration === 0 || active.duration > 1);
        const q = searchActive.toLowerCase();
        return activeVips.filter((a) => {
            const pkg = groupByPackage.get(a.packageName);
            return (
                a.playerName.toLowerCase().includes(q) ||
                a.playerUniqueId.toLowerCase().includes(q) ||
                a.packageName.toLowerCase().includes(q) ||
                (pkg?.group?.toLowerCase().includes(q) ?? false)
            );
        }).filter((active) => active.duration === 0 || active.duration > 1);
    }, [searchActive, activeVips, groupByPackage]);

    const matchingCodes = useMemo(() => {
        const bySearch = (() => {
            if (!searchCodes.trim()) return codes;
            const q = searchCodes.trim().toLowerCase();
            return codes.filter((c) => {
                return (
                    c.code.toLowerCase().includes(q) ||
                    c.identifier.toLowerCase().includes(q) ||
                    String(c.usedBy).toLowerCase().includes(q) ||
                    (c.usedAt || "").toLowerCase().includes(q) ||
                    (c.email || "").toLowerCase().includes(q) ||
                    (c.type || "").toLowerCase().includes(q)
                );
            });
        })();

        return bySearch.filter((code) => {
            const hasEmail = Boolean(code.email?.trim())
                && !["n/a", "null", "undefined"].includes(code.email!.trim().toLowerCase());
            return (codesTypeFilter === "BOTH" || code.type?.toUpperCase() === codesTypeFilter)
                && (codesUsedFilter === "ALL" || Boolean(code.used) === (codesUsedFilter === "USED"))
                && (codesEmailFilter === "ALL" || hasEmail === (codesEmailFilter === "WITH"))
                && (!codesPackageFilter || code.identifier === codesPackageFilter);
        });
    }, [searchCodes, codes, codesTypeFilter, codesUsedFilter, codesEmailFilter, codesPackageFilter]);

    const filteredCodes = matchingCodes.slice(0, codesPage * pageSize);
    const codeIdentifiers = Array.from(new Set(codes.map((code) => code.identifier))).sort();
    const hasCodeFilters = Boolean(searchCodes.trim() || codesTypeFilter !== "BOTH"
        || codesUsedFilter !== "ALL" || codesEmailFilter !== "ALL" || codesPackageFilter);

    const resetCodeFilters = () => {
        setSearchCodes("");
        setCodesTypeFilter("BOTH");
        setCodesUsedFilter("ALL");
        setCodesEmailFilter("ALL");
        setCodesPackageFilter("");
        setCodesPage(1);
    };

    const fetchMain = useCallback(async () => {
        if (!uid || !trustedDevice) return;
        setApiError(false);
        setLoadingMain(true);
        try {
            const res0 = await fetch(`${apiBase}/v1/pcv/status/${uid}`, { cache: "no-store" });
            if (!res0.ok) {
                setApiError(true);
                return;
            }
            const res = await fetch(`${apiBase}/v1/pcv/data/${uid}`, { cache: "no-store" });
            if (!res.ok) throw new Error(`Failed to fetch data (${res.status})`);

            // Be robust to plain-text error bodies or non-JSON
            const text = await res.text();
            let data: ApiPayload;
            try {
                data = JSON.parse(text);
            } catch {
                throw new Error(text || "Invalid JSON from /v1/pcv/data");
            }

            const v = (data as any).message?.vipPackages ?? [];
            const a = (data as any).message?.activePackages ?? [];
            const p = (data as any).message?.pausedPackages ?? [];
            const loadedKits = (data as any).message?.kits ?? [];

            setVipPackages(v);
            setActiveVips(a);
            setPausedVips(p);
            setKits(loadedKits);
        } catch (e: any) {
            errorToast(e?.message || "Failed to load data");
        } finally {
            setLoadingMain(false);
        }
    }, [uid, apiBase, trustedDevice]);

    const deleteResource = async (type: "CODE" | "VIP" | "ACTIVE_VIP", code: string) => {
        const res = await fetch(
            `${apiBase}/v1/pcv/data/${uid}/${type.toLocaleLowerCase()}/${encodeURIComponent(code)}`,
            { cache: "no-store", method: "DELETE" }
        );
        if (res.ok) okToast(`Deleted ${type.toLowerCase()} ${code}`);
        else errorToast(`Failed to delete ${type.toLowerCase()} ${code}`);
    };

    const fetchCodes = useCallback(async () => {
        if (!uid) return;
        setLoadingCodes(true);
        try {
            const res = await fetch(`${apiBase}/v1/pcv/scrape/${uid}/codes`, {
                cache: "no-store",
                method: "POST",
            });
            if (!res.ok) errorToast(res.status + " Failed to load codes" || "Failed to load codes");
        } catch (e: any) {
            errorToast(e?.message || "Failed to load codes");
        }
    }, [uid, apiBase]);

    const refreshAll = useCallback(async () => {
        await fetchMain();
        if (codes.length > 0) await fetchCodes();
        setTimeout(() => {
            infoToast("Refreshed");
        }, 500);
    }, [fetchMain, fetchCodes, codes.length]);

    // Centralized WS error handler that uses the ref (no race)
    const handleWsError = useCallback((message: string) => {
        const id = updatingToastRef.current;
        if (id != null) {
            toast.update(id, {
                type: "error",
                isLoading: false,
                render: message || "An error occurred",
                closeOnClick: true,
                autoClose: 5000,
            });
            updatingToastRef.current = null;
            setHasUpdatingToast(false);
        } else {
            errorToast(message || "An error occurred");
        }
    }, []);

    const callBacks: Record<string, Callback> = {
        CODES_READY: () => setLoadingCodes(false),
        VIP_READY: () => setLoadingVip(false),
        VIP_UPDATE: () => {
            setLoadingVip(true);
            setVipPackages([]);
            fetch(`${apiBase}/v1/pcv/scrape/${uid}/vips`, { cache: "no-store", method: "POST" });
            const id = updatingToastRef.current;
            if (id != null) {
                toast.update(id, {
                    type: "success",
                    isLoading: false,
                    render: "VIP updated successfully.",
                    closeOnClick: true,
                    autoClose: 3000,
                });
                updatingToastRef.current = null;
                setHasUpdatingToast(false);
            }
        },
        ACTIVE_UPDATE: () => {
            setActiveVips([]);
            fetch(`${apiBase}/v1/pcv/scrape/${uid}/activevips`, { cache: "no-store", method: "POST" });
            const id = updatingToastRef.current;
            if (id != null) {
                toast.update(id, {
                    type: "success",
                    isLoading: false,
                    render: "Active VIP updated.",
                    closeOnClick: true,
                    autoClose: 3000,
                });
                updatingToastRef.current = null;
                setHasUpdatingToast(false);
            }
        },
        PAUSED_UPDATE: () => {
            setPausedVips([]);
            fetch(`${apiBase}/v1/pcv/scrape/${uid}/pausedvips`, { cache: "no-store", method: "POST" });
            const id = updatingToastRef.current;
            if (id != null) {
                toast.update(id, { type: "success", isLoading: false, render: "Queued VIP updated.", closeOnClick: true, autoClose: 3000 });
                updatingToastRef.current = null;
                setHasUpdatingToast(false);
            }
        },
        KIT_UPDATE: () => {
            setKits([]);
            fetch(`${apiBase}/v1/pcv/scrape/${uid}/kits`, { cache: "no-store", method: "POST" });
            const id = updatingToastRef.current;
            if (id != null) {
                toast.update(id, { type: "success", isLoading: false, render: "Kit saved.", closeOnClick: true, autoClose: 3000 });
                updatingToastRef.current = null;
                setHasUpdatingToast(false);
            }
        },
        CODE_UPDATE: () => {
            setCodes([]);
            fetchCodes();
            const id = updatingToastRef.current;
            if (id != null) {
                toast.update(id, {
                    type: "success",
                    isLoading: false,
                    render: "Code updated.",
                    closeOnClick: true,
                    autoClose: 3000,
                });
                updatingToastRef.current = null;
                setHasUpdatingToast(false);
            }
        },
    };

    const { status: wsStatus, isOpen: isWsOpen, lastError: wsLastError, reconnect } = usePCVRealtime({
        enabled: trustedDevice,
        apiBaseUrl: apiBase,
        uid: String(uid || ""),
        setCodes,
        setVipPackages,
        setActiveVips,
        setPausedVips,
        setGroups,
        setKits,
        callBacks,
        onError: handleWsError, // pass handler that reads the ref
    });

    useEffect(() => {
        fetchMain();
    }, [fetchMain]);

    useEffect(() => {
        if (!uid || !trustedDevice) return;
        fetch(`${apiBase}/v1/pcv/scrape/${uid}/groups`, { method: "POST", cache: "no-store" });
        fetch(`${apiBase}/v1/pcv/scrape/${uid}/kits`, { method: "POST", cache: "no-store" });
    }, [apiBase, uid, trustedDevice]);

    const openActiveEditor = (a: ActiveVIP) => {
        setEditingActive(a);
        setActiveEditExpr("");
    };

    const saveActiveEditor = async () => {
        if (updatingToastRef.current) return;
        if (activeEditExpr && !activeExprValid) {
            return errorToast("Invalid duration expression.");
        }
        if (!editingActive || !activeEditExpr) return errorToast("Enter a duration adjustment.");
        const duration = tryParseDurationToSeconds(activeEditExpr);
        if (!duration) return errorToast("Duration adjustment cannot be zero.");

        const id = toast.loading("Updating active VIP...");
        updatingToastRef.current = id;
        setHasUpdatingToast(true);
        try {
            await axios.post(`${apiBase}/v1/pcv/data/${uid}/activevip`, {
                uuid: editingActive.playerUniqueId,
                identifier: editingActive.packageName,
                duration,
            });
            setEditingActive(null);
            setActiveEditExpr("");
        } catch (e: any) {
            toast.dismiss(id);
            updatingToastRef.current = null;
            setHasUpdatingToast(false);
            errorToast(e?.response?.data?.message || "Could not update active VIP.");
        }
    };

    const saveQueuedEditor = async () => {
        if (updatingToastRef.current) return;
        if (!editingQueued || !queuedExprValid) return errorToast("Enter a valid duration adjustment.");
        const duration = tryParseDurationToSeconds(queuedEditExpr);
        if (!duration) return errorToast("Duration adjustment cannot be zero.");
        const id = toast.loading("Updating queued VIP...");
        updatingToastRef.current = id;
        setHasUpdatingToast(true);
        try {
            await axios.post(`${apiBase}/v1/pcv/data/${uid}/pausedvip`, {
                uuid: editingQueued.uuid,
                identifier: editingQueued.packageUi,
                duration,
            });
            setEditingQueued(null);
            setQueuedEditExpr("");
        } catch (e: any) {
            toast.dismiss(id);
            updatingToastRef.current = null;
            setHasUpdatingToast(false);
            errorToast(e?.response?.data?.message || "Could not update queued VIP.");
        }
    };

    const deleteQueuedVip = async (queued: PausedVIP) => {
        if (!window.confirm(`Remove queued ${queued.packageUi} VIP for ${queued.playerName}?`)) return;
        try {
            const res = await fetch(`${apiBase}/v1/pcv/data/${uid}/paused_vip/${encodeURIComponent(queued.uuid)}/${encodeURIComponent(queued.packageUi)}`, { method: "DELETE" });
            if (!res.ok) throw new Error();
            okToast("Queued VIP removed.");
        } catch {
            errorToast("Could not remove queued VIP.");
        }
    };

    const openPackageEditor = (v: VIPPackage) => {
        setEditingPackage(v);
        setPkgGroup(v.group || "");
        setPkgPriority(Number.isFinite(v.priority) ? v.priority : 0);
        setPkgDisplayName(v.displayName || v.name);
        setPkgDuration(Number.isFinite(v.duration as any) ? v.duration : 0);
    };

    const savePackageEditor = () => {
        if (pkgGroup.trim().length === 0) return errorToast("Group is required.");
        if (pkgPriority === "" || Number.isNaN(Number(pkgPriority))) return errorToast("Priority must be a number.");
        if (pkgDuration === "" || Number.isNaN(Number(pkgDuration))) return errorToast("Duration must be a number (seconds).");

        const newPckg: VIPPackage = {
            name: editingPackage!.name,
            displayName: pkgDisplayName.trim(),
            group: pkgGroup.trim(),
            priority: Number(pkgPriority),
            duration: Number(pkgDuration),
            createdAt: editingPackage!.createdAt,
        };

        postVipEdit(newPckg);
        setEditingPackage(null);
    };

    const postVipEdit = async (data: VIPPackage, enableToast: boolean = true) => {
        setLoadingVip(true);
        try {
            const res = await axios.post(`${apiBase}/v1/pcv/data/${uid}/vip`, data);
            if (res.status.toString().startsWith("2")) {
                if (enableToast) {
                    const id = toast.loading("Saving changes...");
                    updatingToastRef.current = id;
                    setHasUpdatingToast(true);
                }
            } else {
                errorToast("Failed to edit VIP Package");
            }
        } catch {
            errorToast("Failed to edit VIP Package");
        } finally {
            setLoadingVip(false);
        }
    };

    // New modal helpers
    const resetNewModalFields = () => {
        setNewPkgName("");
        setNewPkgDisplayName("");
        setNewPkgGroup("");
        setNewPkgPriority("");
        setNewPkgDurationExpr("");

        setNewActivePlayer("");
        setNewActivePackage("");
        setNewActiveDurationExpr("");

        setNewCodeType("VIP");
        setNewCodeVip("");
        setNewCodeDurationExpr("");
    };

    const openNewModal = (type: Exclude<NewModalType, null>) => {
        if (hasUpdatingToast) return; // safety guard
        resetNewModalFields();
        setNewModalType(type);
        setNewModalOpen(true);
    };

    const newModalLock = useRef(false);
    const saveNewModal = async () => {
        // Enter in SlideOver calls onSave directly, bypassing the button's pending lock.
        if (newModalLock.current) return;
        newModalLock.current = true;
        try { await saveNewModalRequest(); } finally { newModalLock.current = false; }
    };

    const saveNewModalRequest = async () => {
        if (!newModalType) return;
        // Validate fields by type
        if (newModalType === "VIP") {
            if (!newPkgName.trim()) return errorToast("Name is required.");
            if (!newPkgDisplayName.trim()) return errorToast("Display name is required.");
            if (!newPkgGroup.trim()) return errorToast("Group is required.");
            if (newPkgPriority === "" || Number.isNaN(Number(newPkgPriority))) return errorToast("Priority must be a number.");
            if (!newPkgDurationExpr.trim() || !isValidDurationExprWithDays(newPkgDurationExpr)) {
                return errorToast("Invalid duration. Use e.g. 3d2h, 30m, 10s.");
            }
            if (vipPackages.find((p) => p.name === newPkgName.trim())) {
                return errorToast("A package with this name already exists.");
            }
            const id: Id = toast.loading("Creating VIP package...");
            updatingToastRef.current = id;
            setHasUpdatingToast(true);

            const newPckg: VIPPackage = {
                name: newPkgName,
                displayName: newPkgDisplayName,
                group: newPkgGroup,
                priority: Number(newPkgPriority),
                duration: tryParseDurationToSeconds(newPkgDurationExpr) || 0,
                createdAt: 0
            };

            postVipEdit(newPckg, false);
        }

        if (newModalType === "ACTIVE") {
            if (!newActivePlayer.trim()) return errorToast("Player name is required.");
            if (!newActivePackage.trim()) return errorToast("Package is required.");
            if (newActiveDurationExpr && !isValidDurationExprWithDays(newActiveDurationExpr)) {
                return errorToast("Invalid duration. Use e.g. 30d, 20m10s.");
            }
            const id = toast.loading("Creating active VIP...");
            updatingToastRef.current = id;
            setHasUpdatingToast(true);
            try {
                await axios.post(`${apiBase}/v1/pcv/data/${uid}/activevip`, {
                    playerName: newActivePlayer.trim(),
                    identifier: newActivePackage,
                    duration: newActiveDurationExpr ? tryParseDurationToSeconds(newActiveDurationExpr) || 0 : groupByPackage.get(newActivePackage)?.duration,
                });
            } catch (e: any) {
                toast.dismiss(id);
                updatingToastRef.current = null;
                setHasUpdatingToast(false);
                errorToast(e?.response?.data?.message || "Could not create active VIP.");
                return;
            }
        }

        if (newModalType === "CODE") {
            if (!newCodeVip.trim()) return errorToast(`Select a ${newCodeType === "VIP" ? "VIP package" : "kit"}.`);
            if (newCodeType === "VIP") {
                if (newCodeDurationExpr && !isValidDurationExprWithDays(newCodeDurationExpr)) {
                    return errorToast("Invalid duration. Use e.g. 30d, 20m10s.");
                }
            }
            const data = {
                type: newCodeType,
                identifier: newCodeVip,
                code: "NEW",
                duration: newCodeType === "VIP" && newCodeDurationExpr ? tryParseDurationToSeconds(newCodeDurationExpr) || 0 : 0,
            };
            try {
                const res = await axios.post(`${apiBase}/v1/pcv/data/${uid}/code`, data);
                if (res.status.toString().startsWith("2")) {
                    const id = toast.loading(`Creating ${newCodeType} code...`);
                    updatingToastRef.current = id;
                    setHasUpdatingToast(true);
                } else errorToast(`Could not create ${newCodeType} code.`);
            } catch (e) {
                errorToast(`Could not create ${newCodeType} code: ${e}`);
            }
        }

        setNewModalOpen(false);
    };

    const saveDisabledNewModal = useMemo(() => {
        if (!newModalType) return true;
        if (newModalType === "VIP") {
            return (
                !newPkgName.trim() ||
                !newPkgDisplayName.trim() ||
                !newPkgGroup.trim() ||
                newPkgPriority === "" ||
                Number.isNaN(Number(newPkgPriority)) ||
                !newPkgDurationExpr.trim() ||
                !isValidDurationExprWithDays(newPkgDurationExpr)
            );
        }
        if (newModalType === "ACTIVE") {
            return (
                !newActivePlayer.trim() ||
                !newActivePackage.trim() ||
                (newActiveDurationExpr.trim().length > 0 && !isValidDurationExprWithDays(newActiveDurationExpr))
            );
        }
        if (newModalType === "CODE") {
            return !newCodeVip.trim() || (newCodeType === "VIP" && newCodeDurationExpr.trim().length > 0 && !isValidDurationExprWithDays(newCodeDurationExpr));
        }
        return true;
    }, [
        newModalType,
        newPkgName,
        newPkgGroup,
        newPkgPriority,
        newPkgDurationExpr,
        newActivePlayer,
        newActivePackage,
        newActiveDurationExpr,
        newCodeType,
        newCodeVip,
        newCodeDurationExpr,
        newPkgDisplayName,
    ]);

    if (!trustedDevice) {
        return (
            <div className="mx-auto flex min-h-[65vh] max-w-lg items-center px-4">
                <Surface className="w-full space-y-4 rounded-lg border border-zinc-800 bg-zinc-950 p-6">
                    <h1 className="text-lg font-semibold">Trust this device</h1>
                    <p className="text-sm text-zinc-400">
                        Confirm this browser in-game using the player who opened the editor.
                        Click the chat message or enter the command below. Only confirm a request you initiated.
                    </p>
                    {trustCommand && (
                        <HoverDiv onClick={() => copyToClipboard(trustCommand)} className="w-full break-all p-3 text-left text-xs" icon={<IoMdClipboard />}>
                            {trustCommand}
                        </HoverDiv>
                    )}
                    <p className="text-xs text-zinc-500">Confirmation expires after 5 minutes. The editor opens automatically once approved.</p>
                    {trustError && <p role="alert" className="text-sm text-red-400">{trustError}</p>}
                    <HoverDiv onClick={() => setTrustAttempt((value) => value + 1)} icon={<LuRefreshCw />}>
                        Request confirmation again
                    </HoverDiv>
                </Surface>
            </div>
        );
    }

    if ((apiError || !isWsOpen) && !loadingMain) {
        return (
            <div className="mx-auto flex min-h-[60vh] w-full max-w-3xl flex-col items-center justify-center gap-4 px-4">
                <Surface className="rounded-lg border border-zinc-800 bg-zinc-950 p-6 text-center">
                    <h2 className="text-lg font-semibold">
                        {!apiError && !isWsOpen ? "WebSocket is not connected" : "No sessions under this uniqueId"}
                    </h2>
                    <p className="mt-1 text-sm text-zinc-400">UID: {String(uid)}</p>
                    <div className="mt-4 flex items-center justify-center gap-2">
                        <NativeButton variant="primary"
                            onClick={() => {
                                setApiError(false);
                                router.refresh();
                            }}
                            className="rounded border border-blue-600 bg-blue-500 px-3 py-1.5 text-sm text-white hover:bg-blue-600"
                        >
                            Retry
                        </NativeButton>
                        <NativeButton variant="warning"
                            onClick={reconnect}
                            className="rounded border border-amber-600 bg-amber-500 px-3 py-1.5 text-sm text-white hover:bg-amber-600"
                        >
                            Reconnect WS
                        </NativeButton>
                    </div>
                    <div className="mt-3 text-xs text-zinc-500">
                        If this persists, ensure the UID is correct and a session is active.
                    </div>
                </Surface>
            </div>
        );
    }

    return (
        <div className="w-full min-w-0 px-3 py-4 sm:px-5">
            {/* Top bar - compact toolbar */}
            <div className="mb-5 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div className="flex min-w-0 flex-wrap items-center gap-3">
                    <h1 className="text-lg font-semibold">Playcore Editor</h1>
                    <NativeButton
                        type="button"
                        onClick={() => copyToClipboard(String(uid))}
                        title="Copy editor ID"
                        className="inline-flex min-w-0 items-center gap-2 rounded border border-zinc-800 px-2 py-1 text-xs text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200"
                    >
                        <span className="truncate">UID: {uid}</span>
                        <IoMdClipboard className="shrink-0" />
                    </NativeButton>
                </div>
                <div className="flex items-center gap-2">
                    <NativeButton
                        onClick={refreshAll}
                        disabled={loadingMain || hasUpdatingToast}
                        className="inline-flex items-center gap-2 rounded border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-sm text-zinc-200 hover:bg-zinc-800 disabled:cursor-wait disabled:opacity-50"
                    >
                        <LuRefreshCw className={loadingMain ? "animate-spin" : ""} />
                        Refresh
                    </NativeButton>
                    {!isWsOpen && (
                        <NativeButton variant="warning"
                            onClick={reconnect}
                            className="rounded border border-amber-600 bg-amber-500 px-3 py-1.5 text-sm text-white hover:bg-amber-600"
                        >
                            Reconnect WS
                        </NativeButton>
                    )}
                    <div
                        className={clsx(
                            "flex items-center gap-2 rounded px-2 py-1 text-xs",
                            isWsOpen
                                ? "bg-emerald-500/10 text-emerald-300"
                                : wsStatus === "connecting"
                                    ? "bg-blue-500/10 text-blue-300"
                                    : wsStatus === "error"
                                        ? "bg-red-500/10 text-red-300"
                                        : "bg-zinc-700 text-zinc-300"
                        )}
                    >
            <span
                className={clsx(
                    "h-2 w-2 rounded-full",
                    isWsOpen
                        ? "bg-emerald-400"
                        : wsStatus === "connecting"
                            ? "bg-blue-400"
                            : wsStatus === "error"
                                ? "bg-red-400"
                                : "bg-zinc-400"
                )}
            />
                        <span>
              {isWsOpen
                  ? "Connected"
                  : wsStatus === "connecting"
                      ? "Connecting..."
                      : wsStatus === "error"
                          ? "Error"
                          : "Closed"}
            </span>
                    </div>
                </div>
            </div>

            <nav className="mb-4 flex gap-1 rounded-lg border border-zinc-800 bg-zinc-950 p-1" aria-label="Editor sections">
                <HoverDiv onClick={() => setActiveTab("VIP")} className={clsx("flex-1 px-3 py-1.5 text-xs sm:flex-none", activeTab === "VIP" && "border-indigo-500 bg-indigo-500/10 text-indigo-200")}>VIP &amp; Codes</HoverDiv>
                <HoverDiv onClick={() => setActiveTab("KITS")} className={clsx("flex-1 px-3 py-1.5 text-xs sm:flex-none", activeTab === "KITS" && "border-indigo-500 bg-indigo-500/10 text-indigo-200")}>Kits <span className="text-zinc-500">{kits.length}</span></HoverDiv>
            </nav>

            {/* LuckPerms-like layout */}
            {activeTab === "KITS" ? (
                <KitsEditor kits={kits} apiBase={apiBase} uid={String(uid)} onReload={() => fetch(`${apiBase}/v1/pcv/scrape/${uid}/kits`, { method: "POST", cache: "no-store" }).then(() => undefined)} />
            ) : (
            <div className="grid grid-cols-1 gap-4 2xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                {/* Left/main column */}
                <div className="min-w-0 space-y-4">
                    {/* Active VIPs */}
                    <Panel
                        title="Active VIPs"
                        collapsed={isActiveSectionCollapsed}
                        subtitle={`${filteredActiveVips.length} active`}
                        actions={
                            <div className="flex max-w-full flex-wrap items-center gap-2">
                                <NativeButton
                                    onClick={() => openNewModal("ACTIVE")}
                                    disabled={hasUpdatingToast}
                                    className={clsx(
                                        "rounded border border-emerald-600 bg-emerald-500 px-2.5 py-1 text-xs text-white",
                                        hasUpdatingToast ? "opacity-50 cursor-not-allowed" : "hover:bg-emerald-600"
                                    )}
                                >
                                    <span className="inline-flex items-center gap-1.5"><LuPlus /> Add VIP</span>
                                </NativeButton>
                                <SearchInput
                                    value={searchActive}
                                    onChange={(value) => {
                                        setSearchActive(value);
                                        if (value.trim()) {
                                            setActiveSectionCollapsed(false);
                                        }
                                    }}
                                    placeholder="Search players, UUIDs, packages, groups..."
                                    className="w-48 max-w-full sm:w-56"
                                />
                                <NativeButton
                                    type="button"
                                    onClick={() => setActiveSectionCollapsed(!isActiveSectionCollapsed)}
                                    aria-expanded={!isActiveSectionCollapsed}
                                    aria-label={isActiveSectionCollapsed ? "Expand active VIPs" : "Collapse active VIPs"}
                                    title={isActiveSectionCollapsed ? "Expand" : "Collapse"}
                                    className="rounded border border-zinc-700 p-2 text-zinc-300 hover:bg-zinc-800"
                                >
                                    {isActiveSectionCollapsed ? <FaChevronDown /> : <FaChevronUp />}
                                </NativeButton>
                            </div>
                        }
                    >
                        {loadingMain ? (
                            <SectionSkeleton rows={4} />
                        ) : filteredActiveVips.length === 0 ? (
                            <div className="text-sm text-zinc-400">No active VIPs</div>
                        ) : (
                            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                                {filteredActiveVips.map((a) => {
                                    const pkg = groupByPackage.get(a.packageName);
                                    const queued = pausedVips
                                        .filter((entry) => entry.uuid.replaceAll("-", "") === a.playerUniqueId.replaceAll("-", ""))
                                        .sort((left, right) => right.priority - left.priority || left.id - right.id);
                                    const expanded = expandedPlayers.has(a.playerUniqueId);
                                    return (
                                        <Surface
                                            key={`${a.playerUniqueId}-${a.packageName}`}
                                            className="rounded border border-zinc-800 bg-zinc-950 p-3"
                                        >
                                            <div className="flex items-start gap-3">
                                                <img src={AVATAR_URL(a.playerName, 48)} alt={a.playerName} className="h-10 w-10 rounded" onError={(e) => { (e.currentTarget as HTMLImageElement).src = AVATAR_URL("00000000000000000000000000000000", 48); }} />
                                                <div className="min-w-0 flex-1">
                                                <div className="flex items-start justify-between gap-3">
                                                    <div className="min-w-0">
                                                        <div className="truncate font-medium">{a.playerName}</div>
                                                        <span className="mt-1 inline-block max-w-full break-words rounded bg-zinc-800 px-2 py-0.5 text-xs text-zinc-300">
                                                            <McText text={pkg?.displayName || a.packageName} />
                                                            <span className="ml-1 text-zinc-500">({a.packageName})</span>
                                                        </span>
                                                    </div>

                                                    <div className="flex items-center gap-1">
                                                        <NativeButton
                                                            type="button"
                                                            onClick={() => openActiveEditor(a)}
                                                            className={`rounded p-1 ${hasUpdatingToast ? "opacity-50 cursor-not-allowed" : "hover:bg-zinc-800"}`}
                                                            disabled={hasUpdatingToast}
                                                            title="Edit"
                                                        >
                                                            <IoEllipsisHorizontal className="h-5 w-5 text-zinc-300" />
                                                        </NativeButton>
                                                        <NativeDeleteButton
                                                            type="button"
                                                            onClick={() =>
                                                                deleteResource("ACTIVE_VIP", `${a.playerUniqueId}`)
                                                            }
                                                            disabled={hasUpdatingToast}
                                                            className={`rounded p-1 ${hasUpdatingToast ? "opacity-50 cursor-not-allowed" : "hover:bg-red-500/10"}`}
                                                            title="Delete"
                                                        >

                                                        </NativeDeleteButton>
                                                    </div>
                                                </div>

                                                {/* Details: each on its own line, with tiny copy on UUID */}
                                                <div className="mt-2 space-y-1 text-xs text-zinc-400">
                                                    <div className="flex items-center gap-1">
                                                        <span className="text-zinc-500">UUID:</span>
                                                        <span className="truncate" title={a.playerUniqueId}>
                              {a.playerUniqueId}
                            </span>
                                                        <NativeButton
                                                            type="button"
                                                            aria-label="Copy UUID"
                                                            onClick={() => copyToClipboard(a.playerUniqueId)}
                                                            className="inline-flex items-center rounded p-1 hover:bg-zinc-800"
                                                        >
                                                            <IoMdClipboard className="h-3 w-3 text-zinc-400" />
                                                        </NativeButton>
                                                    </div>
                                                    <div className="flex items-center gap-2">
                                                        {a.duration === 0 ? <LuInfinity className="shrink-0 text-zinc-500" /> : <LuClock3 className="shrink-0 text-zinc-500" />}
                                                        <span>{a.duration === 0 ? "Permanent" : secondsToHuman(a.duration)}</span>
                                                    </div>
                                                    <div className="flex items-center gap-2">
                                                        <LuShield className="shrink-0 text-zinc-500" title="LuckPerms group" />
                                                        <span>{pkg?.group || "-"}</span>
                                                    </div>
                                                </div>
                                            </div>
                                            </div>
                                            {queued.length > 0 && (
                                                <>
                                                    <HoverDiv
                                                        onClick={() => setExpandedPlayers((current) => {
                                                            const next = new Set(current);
                                                            if (next.has(a.playerUniqueId)) next.delete(a.playerUniqueId); else next.add(a.playerUniqueId);
                                                            return next;
                                                        })}
                                                        className="mt-2 w-full justify-between border-amber-900/60 bg-amber-950/20 px-2 py-1.5 text-xs text-amber-200"
                                                    >
                                                        <span>{queued.length} queued VIP{queued.length === 1 ? "" : "s"}</span>
                                                        {expanded ? <FaChevronUp /> : <FaChevronDown />}
                                                    </HoverDiv>
                                                    {expanded && (
                                                        <div className="mt-2 space-y-1.5 border-l-2 border-amber-700/50 pl-2">
                                                            {queued.map((entry, queueIndex) => (
                                                                <div key={`${entry.id}-${entry.packageUi}`} className="flex items-center justify-between gap-2 rounded bg-zinc-900 px-2 py-1.5 text-xs">
                                                                    <div className="min-w-0">
                                                                        <div className="truncate"><span className="mr-1 text-amber-400">#{queueIndex + 1}</span><McText text={entry.displayName || entry.packageUi} /> <span className="text-zinc-500">({entry.packageUi})</span></div>
                                                                        <div className="mt-1 flex items-center gap-1.5 text-zinc-500">
                                                                            <LuClock3 className="shrink-0" />
                                                                            <span>{secondsToHuman(entry.duration)} · {entry.group || "no group"}</span>
                                                                        </div>
                                                                    </div>
                                                                    <div className="flex shrink-0 gap-1">
                                                                        <HoverDiv onClick={() => { setEditingQueued(entry); setQueuedEditExpr(""); }} disabled={hasUpdatingToast} className="h-7 w-7 p-0" title="Adjust queued time" icon={<FaPen />} />
                                                                        <DeleteButton  onClick={() => deleteQueuedVip(entry)} disabled={hasUpdatingToast} className="h-7 w-7 p-0" title="Remove queued VIP"  />
                                                                    </div>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    )}
                                                </>
                                            )}
                                        </Surface>
                                    );
                                })}
                            </div>
                        )}
                    </Panel>

                    {/* VIP Packages */}
                    <Panel
                        title="VIP Packages"
                        subtitle={`${vipPackages.length} packages`}
                        actions={
                            <NativeButton
                                onClick={() => openNewModal("VIP")}
                                disabled={hasUpdatingToast}
                                className={clsx(
                                    "rounded border border-emerald-600 bg-emerald-500 px-2.5 py-1 text-xs text-white",
                                    hasUpdatingToast ? "opacity-50 cursor-not-allowed" : "hover:bg-emerald-600"
                                )}
                            >
                                <span className="inline-flex items-center gap-1.5"><LuPackage /> New package</span>
                            </NativeButton>
                        }
                    >
                        {(loadingMain || loadingVip) ? (
                            <SectionSkeleton rows={4} />
                        ) : vipPackages.length === 0 ? (
                            <div className="text-sm text-zinc-400">No VIP packages</div>
                        ) : (
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                {vipPackages
                                    .slice()
                                    .sort((a, b) => b.priority - a.priority)
                                    .map((v) => (
                                        <Surface key={v.name} className="rounded border border-zinc-800 bg-zinc-950 p-3 transition-colors hover:border-zinc-700">
                                            <div className="flex items-start justify-between gap-3">
                                                <div className="min-w-0">
                                                    <div className="truncate font-medium">
                                                        <McText text={v.displayName + " &r&8(" + v.name + ")"} />
                                                    </div>
                                                    <div className="mt-1 text-xs text-zinc-400">
                                                        <span className="mr-2 rounded bg-zinc-800 px-1.5 py-0.5">group: {v.group}</span>
                                                        <span className="mr-2 rounded bg-zinc-800 px-1.5 py-0.5">prio: {v.priority}</span>
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-1">
                                                    <div className="text-right text-xs text-zinc-300">
                                                        <div className="flex items-center gap-1.5" title="Default package duration">
                                                            {v.duration === 0 ? <LuInfinity /> : <LuClock3 />}
                                                            <span>{secondsToHuman(v.duration)}</span>
                                                        </div>
                                                    </div>
                                                    <NativeButton
                                                        type="button"
                                                        disabled={hasUpdatingToast}
                                                        onClick={() => openPackageEditor(v)}
                                                        className={`rounded p-1 ${hasUpdatingToast ? "opacity-50 cursor-not-allowed" : "hover:bg-zinc-800"}`}
                                                        title="Edit"
                                                    >
                                                        <FaPen className="h-4 w-4 text-zinc-300" />
                                                    </NativeButton>
                                                </div>
                                            </div>
                                        </Surface>
                                    ))}
                            </div>
                        )}
                    </Panel>
                </div>

                {/* Right/side panel (Codes) */}
                <div className="min-w-0 space-y-4">
                    <Panel
                        title="Codes"
                        subtitle={codes.length ? `${matchingCodes.length} matching / ${codes.length} total` : "Not loaded initially"}
                        actions={
                            <div className="flex flex-wrap items-center gap-2">
                                {(codes.length > 0 && !loadingCodes) && (
                                    <>
                                        <SegmentedFilter
                                            options={[
                                                { label: "Both", value: "BOTH" as const },
                                                { label: "VIP", value: "VIP" as const },
                                                { label: "KIT", value: "KIT" as const },
                                            ]}
                                            value={codesTypeFilter}
                                            onChange={setCodesTypeFilter}
                                        />
                                        <SearchInput
                                            value={searchCodes}
                                            onChange={setSearchCodes}
                                            placeholder="Search codes..."
                                            className="w-40"
                                        />
                                    </>
                                )}
                                <NativeButton
                                    onClick={() => openNewModal("CODE")}
                                    disabled={hasUpdatingToast || codes.length === 0 || loadingCodes}
                                    className={clsx(
                                        "rounded border border-emerald-600 bg-emerald-500 px-2.5 py-1 text-xs text-white",
                                        (hasUpdatingToast || codes.length === 0 || loadingCodes) ? "opacity-50 cursor-not-allowed" : "hover:bg-emerald-600"
                                    )}
                                >
                                    <span className="inline-flex items-center gap-1.5"><LuKeyRound /> New code</span>
                                </NativeButton>
                                <NativeButton data-active={(loadingCodes || hasUpdatingToast)}
                                    onClick={fetchCodes}
                                    disabled={loadingCodes || hasUpdatingToast}
                                    className={clsx(
                                        "rounded border px-2.5 py-1 text-xs",
                                        (loadingCodes || hasUpdatingToast)
                                            ? "cursor-not-allowed border-zinc-700 bg-zinc-800 text-zinc-400"
                                            : "border-indigo-600 bg-indigo-500 text-white hover:bg-indigo-600"
                                    )}
                                >
                                    {loadingCodes ? (
                                        <span className="flex items-center gap-2">
                      <LoadingDot /> Loading
                    </span>
                                    ) : codes.length ? "Reload" : "Load"}
                                </NativeButton>
                            </div>
                        }
                    >
                        {codes.length > 0 && (
                            <div className="mb-3 flex flex-wrap items-end gap-2 border-b border-zinc-800 pb-3">
                                {[
                                    { label: "Usage", value: codesUsedFilter, change: setCodesUsedFilter, options: [["ALL", "All codes"], ["USED", "Used"], ["UNUSED", "Unused"]] },
                                    { label: "Email", value: codesEmailFilter, change: setCodesEmailFilter, options: [["ALL", "Any email"], ["WITH", "With email"], ["WITHOUT", "Without email"]] },
                                    { label: "Package / kit", value: codesPackageFilter, change: setCodesPackageFilter, options: [["", "All packages / kits"], ...codeIdentifiers.map((identifier) => [identifier, identifier])] },
                                ].map((filter) => (
                                    <label key={filter.label} className="flex min-w-0 flex-col gap-1 text-xs text-zinc-400">
                                        <span>{filter.label}</span>
                                        <SelectControl
                                            value={filter.value}
                                            onChange={(event) => filter.change(event.target.value)}
                                            className="max-w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-zinc-200 outline-none focus:border-zinc-500"
                                        >
                                            {filter.options.map(([value, label]) => (
                                                <option key={value} value={value}>{label}</option>
                                            ))}
                                        </SelectControl>
                                    </label>
                                ))}
                                {hasCodeFilters && (
                                    <NativeButton
                                        type="button"
                                        onClick={resetCodeFilters}
                                        className="rounded px-2 py-1.5 text-xs text-zinc-400 hover:bg-zinc-800 hover:text-white"
                                    >
                                        Clear filters
                                    </NativeButton>
                                )}
                            </div>
                        )}
                        {loadingCodes ? (
                            <SectionSkeleton rows={8} rowHeight="h-10" />
                        ) : filteredCodes.length === 0 ? (
                            <div className="text-sm text-zinc-400">
                                {codes.length === 0
                                    ? 'Codes are not part of initial payload. Click "Load" to fetch them.'
                                    : "No codes match your filters."}
                            </div>
                        ) : (
                            <>
                                {/* Desktop/tablet: table with sticky header and scroll */}
                                <div className="hidden max-h-[520px] overflow-y-auto rounded border border-zinc-800 md:block">
                                    <table className="w-full table-fixed break-words text-left text-xs">
                                        <thead className="sticky top-0 z-10 bg-zinc-900 text-zinc-400">
                                        <tr className="border-b border-zinc-800">
                                            <th className="px-3 py-2">Code</th>
                                            <th className="px-3 py-2">Type</th>
                                            <th className="px-3 py-2">Identifier</th>
                                            <th className="px-3 py-2">Used</th>
                                            <th className="px-3 py-2">Used By</th>
                                            <th className="px-3 py-2">Used At</th>
                                            <th className="px-3 py-2">Email</th>
                                            <th className="px-3 py-2"></th>
                                        </tr>
                                        </thead>
                                        <tbody>
                                        {filteredCodes.map((c) => (
                                            <tr key={c.uniqueId || c.code} className="border-b border-zinc-800 transition-colors hover:bg-zinc-800/40">
                                                <td className="break-all px-3 py-2 font-mono">
                                                    <NativeButton
                                                        type="button"
                                                        onClick={() => copyToClipboard(c.code)}
                                                        title="Copy code"
                                                        className="inline-flex items-center gap-1.5 text-left hover:text-white"
                                                    >
                                                        <span>{c.code}</span>
                                                        <IoMdClipboard className="shrink-0 text-zinc-500" />
                                                    </NativeButton>
                                                </td>
                                                <td className="px-3 py-2">
                            <span
                                className={clsx(
                                    "rounded px-1.5 py-0.5",
                                    c.type === "VIP"
                                        ? "bg-yellow-500/10 text-yellow-300"
                                        : "bg-sky-500/10 text-sky-300"
                                )}
                            >
                              {c.type}
                            </span>
                                                </td>
                                                <td className="max-w-[180px] truncate px-3 py-2">{c.identifier}</td>
                                                <td className="px-3 py-2">
                            <span
                                className={clsx(
                                    "rounded px-1.5 py-0.5",
                                    c.used ? "bg-red-500/10 text-red-300" : "bg-emerald-500/10 text-emerald-300"
                                )}
                            >
                              {c.used ? "Yes" : "No"}
                            </span>
                                                </td>
                                                <td className="max-w-[140px] truncate px-3 py-2">{String(c.usedBy)}</td>
                                                <td className="max-w-[220px] truncate px-3 py-2">{c.usedAt || "N/A"}</td>
                                                <td className="px-3 py-2">
                                                    {c.email && c.email !== "N/A" ? (
                                                        <NativeButton
                                                            className="rounded p-1 hover:bg-zinc-800"
                                                            title={`${c.email} (click to copy)`}
                                                            onClick={() => copyToClipboard(c.email!)}
                                                        >
                                                            <IoMail className="h-4 w-4 text-zinc-300" />
                                                        </NativeButton>
                                                    ) : (
                                                        <span className="text-zinc-500">—</span>
                                                    )}
                                                </td>
                                                <td className="px-3 py-2">
                                                    <NativeDeleteButton
                                                        className="rounded p-1 hover:bg-red-500/10"
                                                        onClick={() => deleteResource("CODE", c.code)}
                                                        title="Delete code"
                                                    >

                                                    </NativeDeleteButton>
                                                </td>
                                            </tr>
                                        ))}
                                        </tbody>
                                    </table>
                                </div>

                                {/* Mobile: cards, no horizontal overflow */}
                                <div className="md:hidden">
                                    <div className="max-h-[520px] space-y-2 overflow-auto">
                                        {filteredCodes.map((c) => (
                                            <Surface
                                                key={c.uniqueId || c.code}
                                                className="rounded border border-zinc-800 bg-zinc-950 p-3"
                                            >
                                                <div className="flex items-center justify-between gap-3">
                                                    <div className="font-mono text-sm">{c.code}</div>
                                                    <span
                                                        className={clsx(
                                                            "rounded px-1.5 py-0.5 text-xs",
                                                            c.type === "VIP"
                                                                ? "bg-yellow-500/10 text-yellow-300"
                                                                : "bg-sky-500/10 text-sky-300"
                                                        )}
                                                    >
                            {c.type}
                          </span>
                                                </div>
                                                <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-zinc-400">
                                                    <div className="truncate">
                                                        <span className="text-zinc-500">Identifier: </span>
                                                        {c.identifier}
                                                    </div>
                                                    <div className="truncate">
                                                        <span className="text-zinc-500">Used: </span>
                                                        <span
                                                            className={clsx(
                                                                "rounded px-1 py-0.5",
                                                                c.used ? "bg-red-500/10 text-red-300" : "bg-emerald-500/10 text-emerald-300"
                                                            )}
                                                        >
                              {c.used ? "Yes" : "No"}
                            </span>
                                                    </div>
                                                    <div className="truncate">
                                                        <span className="text-zinc-500">Used By: </span>
                                                        {String(c.usedBy)}
                                                    </div>
                                                    <div className="truncate">
                                                        <span className="text-zinc-500">Used At: </span>
                                                        {c.usedAt || "N/A"}
                                                    </div>
                                                    <div className="col-span-2 flex items-center gap-2 truncate">
                                                        <span className="text-zinc-500">Email: </span>
                                                        {c.email && c.email !== "N/A" ? (
                                                            <>
                                <span className="truncate" title={c.email}>
                                  {c.email}
                                </span>
                                                                <NativeButton
                                                                    className="rounded p-1 hover:bg-zinc-800"
                                                                    title="Copy email"
                                                                    onClick={() => copyToClipboard(c.email!)}
                                                                >
                                                                    <IoMdClipboard className="h-3 w-3 text-zinc-400" />
                                                                </NativeButton>
                                                            </>
                                                        ) : (
                                                            <span className="text-zinc-500">—</span>
                                                        )}
                                                    </div>
                                                </div>
                                                <div className="mt-2 flex justify-end">
                                                    <NativeDeleteButton
                                                        className="rounded p-1 hover:bg-red-500/10"
                                                        onClick={() => deleteResource("CODE", c.code)}
                                                        title="Delete code"
                                                    >

                                                    </NativeDeleteButton>
                                                </div>
                                            </Surface>
                                        ))}
                                    </div>
                                </div>

                                {filteredCodes.length < matchingCodes.length && (
                                    <div className="mt-3 flex justify-center">
                                        <NativeButton
                                            onClick={() => setCodesPage((p) => p + 1)}
                                            className="rounded border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-sm text-zinc-200 hover:bg-zinc-700"
                                        >
                                            Load more
                                        </NativeButton>
                                    </div>
                                )}
                            </>
                        )}
                    </Panel>
                </div>
            </div>
            )}

            {/* Footer */}
            <div className="mt-6 text-center text-xs text-zinc-500">
                WebSocket:{" "}
                <span
                    className={clsx(
                        "rounded px-1 py-0.5",
                        isWsOpen
                            ? "bg-emerald-500/10 text-emerald-300"
                            : wsStatus === "connecting"
                                ? "bg-blue-500/10 text-blue-300"
                                : wsStatus === "error"
                                    ? "bg-red-500/10 text-red-300"
                                    : "bg-zinc-700 text-zinc-300"
                    )}
                >
          {isWsOpen
              ? "Connected"
              : wsStatus === "connecting"
                  ? "Connecting"
                  : wsStatus === "error"
                      ? "Error"
                      : "Closed"}
        </span>
                {wsStatus === "closed" && (
                    <span className="ml-2 text-zinc-400">WS may close due to inactivity — use Reconnect.</span>
                )}
                {wsLastError ? <span className="ml-2 text-red-400">({wsLastError})</span> : null}
            </div>

            {/* SlideOver: New (shared) */}
            <SlideOver
                title={
                    newModalType === "VIP"
                        ? "New VIP Package"
                        : newModalType === "ACTIVE"
                            ? "New Active VIP"
                            : newModalType === "CODE"
                                ? "New Code"
                                : "New"
                }
                open={newModalOpen}
                onClose={() => setNewModalOpen(false)}
                onSave={saveNewModal}
                saveDisabled={saveDisabledNewModal}
                saveLabel="Save"
            >
                {/* VIP form */}
                {newModalType === "VIP" && (
                    <div className="space-y-4">
                        <div className="grid grid-cols-1 gap-3">
                            <div>
                                <label className="mb-1 block text-xs text-zinc-400">Name</label>
                                <MainStringInput
                                    value={newPkgName}
                                    onChange={setNewPkgName}
                                    className="w-full border-zinc-700 bg-zinc-900" inputClassName="px-3 py-2 text-sm"
                                />
                            </div>
                            <div>
                                <label className="mb-1 block text-xs text-zinc-400">Display Name</label>
                                <MainStringInput
                                    value={newPkgDisplayName}
                                    onChange={setNewPkgDisplayName}
                                    placeholder="Supports MC color codes (&a, &6, ...)"
                                    className="w-full border-zinc-700 bg-zinc-900" inputClassName="px-3 py-2 text-sm"
                                />
                            </div>
                            <div>
                                <label className="mb-1 block text-xs text-zinc-400">LuckPerms group</label>
                                <MainStringInput
                                    list="pcv-luckperms-groups"
                                    value={newPkgGroup}
                                    onChange={setNewPkgGroup}
                                    placeholder={groups.length ? "Select or enter a group" : "Loading LuckPerms groups..."}
                                    className="w-full border-zinc-700 bg-zinc-900" inputClassName="px-3 py-2 text-sm"
                                />
                                <datalist id="pcv-luckperms-groups">
                                    {groups.map((group) => <option key={group} value={group} />)}
                                </datalist>
                            </div>
                            <div>
                                <label className="mb-1 block text-xs text-zinc-400">Priority</label>
                                <MainStringInput
                                    type="number"
                                    value={newPkgPriority}
                                    onChange={(value) => setNewPkgPriority(value === "" ? "" : Number(value))}
                                    className="w-full border-zinc-700 bg-zinc-900" inputClassName="px-3 py-2 text-sm"
                                />
                            </div>
                            <div>
                                <label className="mb-1 block text-xs text-zinc-400">Duration (e.g. 3d2h, 30m, 20s)</label>
                                <MainStringInput
                                    value={newPkgDurationExpr}
                                    onChange={setNewPkgDurationExpr}
                                    className={clsx(
                                        "w-full bg-zinc-900",
                                        newPkgDurationExpr && !isValidDurationExprWithDays(newPkgDurationExpr)
                                            ? "border-red-600 focus:border-red-600"
                                            : "border-zinc-700 focus:border-zinc-500"
                                    )}
                                    inputClassName="px-3 py-2 text-sm"
                                />
                                {newPkgDurationExpr && !isValidDurationExprWithDays(newPkgDurationExpr) && (
                                    <div className="mt-1 text-xs text-red-400">Invalid duration expression.</div>
                                )}
                            </div>
                        </div>

                        {/* Preview for new package */}
                        <Surface className="rounded border border-zinc-800 bg-zinc-950 p-3 text-xs text-zinc-400">
                            <div className="mb-1 text-zinc-500">Preview</div>
                            <div className="flex items-center justify-between gap-3">
                                <div className="min-w-0">
                                    <div className="truncate font-medium">
                                        <McText text={newPkgDisplayName || newPkgName || "Display name preview"} />
                                    </div>
                                    <div className="mt-1 text-xs text-zinc-400">
                    <span className="mr-2 rounded bg-zinc-800 px-1.5 py-0.5">
                      group: {newPkgGroup || "-"}
                    </span>
                                        <span className="mr-2 rounded bg-zinc-800 px-1.5 py-0.5">
                      prio: {newPkgPriority === "" ? 0 : newPkgPriority}
                    </span>
                                    </div>
                                </div>
                                <div className="text-right text-xs text-zinc-300">
                                    <div>Duration: {newPkgDurationExpr || "-"}</div>
                                </div>
                            </div>
                        </Surface>
                    </div>
                )}

                {/* ACTIVE form */}
                {newModalType === "ACTIVE" && (
                    <div className="space-y-4">
                        <div className="grid grid-cols-1 gap-3">
                            <div>
                                <label className="mb-1 block text-xs text-zinc-400">Player name</label>
                                <MainStringInput
                                    value={newActivePlayer}
                                    onChange={setNewActivePlayer}
                                    className="w-full border-zinc-700 bg-zinc-900" inputClassName="px-3 py-2 text-sm"
                                />
                            </div>
                            <div>
                                <label className="mb-1 block text-xs text-zinc-400">Package</label>
                                <SelectControl
                                    value={newActivePackage}
                                    onChange={(e) => setNewActivePackage(e.target.value)}
                                    className="w-full rounded border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm outline-none focus:border-zinc-500"
                                >
                                    <option value="">Select a package</option>
                                    {vipPackages
                                        .slice()
                                        .sort((a, b) => a.name.localeCompare(b.name))
                                        .map((v) => (
                                            <option key={v.name} value={v.name}>
                                                {v.name}
                                            </option>
                                        ))}
                                </SelectControl>
                            </div>
                            <div>
                                <label className="mb-1 block text-xs text-zinc-400">Duration (optional, e.g. 30d or 20m10s)</label>
                                <MainStringInput
                                    value={newActiveDurationExpr}
                                    onChange={setNewActiveDurationExpr}
                                    className={clsx(
                                        "w-full bg-zinc-900",
                                        newActiveDurationExpr && !isValidDurationExprWithDays(newActiveDurationExpr)
                                            ? "border-red-600 focus:border-red-600"
                                            : "border-zinc-700 focus:border-zinc-500"
                                    )}
                                    inputClassName="px-3 py-2 text-sm"
                                />
                                {newActiveDurationExpr && !isValidDurationExprWithDays(newActiveDurationExpr) && (
                                    <div className="mt-1 text-xs text-red-400">Invalid duration expression.</div>
                                )}
                            </div>
                        </div>
                    </div>
                )}

                {/* CODE form */}
                {newModalType === "CODE" && (
                    <div className="space-y-4">
                        <div className="grid grid-cols-1 gap-3">
                            <div>
                                <label className="mb-1 block text-xs text-zinc-400">Type</label>
                                <div className="flex items-center gap-3">
                                    <label className="flex items-center gap-1 text-sm">
                                        <SelectionInput
                                            type="radio"
                                            className="accent-indigo-500"
                                            checked={newCodeType === "VIP"}
                                            onChange={() => { setNewCodeType("VIP"); setNewCodeVip(""); }}
                                        />
                                        VIP
                                    </label>
                                    <label className="flex items-center gap-1 text-sm">
                                        <SelectionInput
                                            type="radio"
                                            className="accent-indigo-500"
                                            checked={newCodeType === "KIT"}
                                            onChange={() => { setNewCodeType("KIT"); setNewCodeVip(""); setNewCodeDurationExpr(""); }}
                                        />
                                        KIT
                                    </label>
                                </div>
                            </div>

                            <>
                                <div>
                                    <label className="mb-1 block text-xs text-zinc-400">{newCodeType === "VIP" ? "VIP Package" : "Kit"}</label>
                                    <SelectControl
                                        value={newCodeVip}
                                        onChange={(e) => setNewCodeVip(e.target.value)}
                                        className="w-full rounded border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm outline-none focus:border-zinc-500"
                                    >
                                        <option value="">Select {newCodeType === "VIP" ? "a package" : "a kit"}</option>
                                        {(newCodeType === "VIP" ? vipPackages : kits)
                                            .slice()
                                            .sort((a, b) => a.name.localeCompare(b.name))
                                            .map((entry) => <option key={entry.name} value={entry.name}>{entry.name}</option>)}
                                    </SelectControl>
                                </div>
                                {newCodeType === "VIP" && (
                                    <div>
                                        <label className="mb-1 block text-xs text-zinc-400">Duration (optional, e.g. 30d, 20m10s)</label>
                                        <MainStringInput
                                            value={newCodeDurationExpr}
                                            onChange={setNewCodeDurationExpr}
                                            className={clsx(
                                                "w-full rounded bg-zinc-900",
                                                newCodeDurationExpr && !isValidDurationExprWithDays(newCodeDurationExpr)
                                                    ? "border-red-600"
                                                    : "border-zinc-700"
                                            )}
                                            inputClassName="px-3 py-2 text-sm"
                                        />
                                        {newCodeDurationExpr && !isValidDurationExprWithDays(newCodeDurationExpr) && (
                                            <div className="mt-1 text-xs text-red-400">Invalid duration expression.</div>
                                        )}
                                    </div>
                                )}
                            </>
                        </div>
                    </div>
                )}
            </SlideOver>

            <SlideOver
                title={editingQueued ? `Edit queued ${editingQueued.packageUi} VIP` : "Edit queued VIP"}
                open={!!editingQueued}
                onClose={() => setEditingQueued(null)}
                onSave={saveQueuedEditor}
                saveDisabled={!queuedExprValid || hasUpdatingToast}
            >
                <div className="space-y-4">
                    <p className="text-sm text-zinc-400">Add or remove time from this queued VIP. Examples: <code>+7d</code>, <code>-30m</code>.</p>
                    <div className="flex flex-wrap gap-2">
                        {["-7d", "-1d", "+1d", "+7d"].map((value) => <NativeButton key={value} onClick={() => setQueuedEditExpr(value)} className="rounded border border-zinc-700 bg-zinc-800 px-2 py-1 text-xs hover:bg-zinc-700">{value}</NativeButton>)}
                    </div>
                    <MainStringInput value={queuedEditExpr} onChange={setQueuedEditExpr} placeholder="e.g. +2h or -30m" className={clsx("w-full bg-zinc-900", queuedExprValid || !queuedEditExpr ? "border-zinc-700" : "border-red-600")} inputClassName="px-3 py-2 text-sm" />
                    {editingQueued && <Surface className="rounded border border-zinc-800 bg-zinc-950 p-3 text-sm text-zinc-400">Current duration: {secondsToHuman(editingQueued.duration)}</Surface>}
                </div>
            </SlideOver>

            {/* SlideOver: Edit Active VIP (Enter to save supported) */}
            <SlideOver
                title={
                    editingActive ? (
                        <div className="flex items-center gap-2">
                            <span className="font-medium">Edit Active VIP</span>
                            <span className="text-xs text-zinc-400">
                {editingActive.playerName} • {editingActive.packageName}
              </span>
                        </div>
                    ) : (
                        "Edit Active VIP"
                    )
                }
                open={!!editingActive}
                onClose={() => setEditingActive(null)}
                onSave={saveActiveEditor}
                saveDisabled={!activeExprValid || hasUpdatingToast}
            >
                <div className="space-y-4">
                    <div className="text-xs text-zinc-400">
                        Adjust duration using quick actions or enter a custom expression (e.g. 3m12s, -2h10m2s). Press Enter to
                        save.
                    </div>

                    <div className="flex flex-wrap gap-2">
                        {["-6h", "-2h", "-30m", "+30m", "+2h", "+6h"].map((x) => (
                            <NativeButton
                                key={x}
                                onClick={() => setActiveEditExpr(x)}
                                className="rounded border border-zinc-700 bg-zinc-800 px-2 py-1 text-xs text-zinc-200 hover:bg-zinc-700"
                            >
                                {x}
                            </NativeButton>
                        ))}
                    </div>

                    <div>
                        <label className="mb-1 block text-xs text-zinc-400">Custom</label>
                        <MainStringInput
                            value={activeEditExpr}
                            onChange={setActiveEditExpr}
                            placeholder='e.g. "3m12s" or "-2h10m2s"'
                            className={clsx(
                                "w-full bg-zinc-900",
                                activeExprValid ? "border-zinc-700 focus:border-zinc-500" : "border-red-600 focus:border-red-600"
                            )}
                            inputClassName="px-3 py-2 text-sm"
                        />
                        {!activeExprValid && <div className="mt-1 text-xs text-red-400">Invalid duration expression.</div>}
                    </div>

                    {editingActive && (
                        <Surface className="rounded border border-zinc-800 bg-zinc-950 p-3 text-xs text-zinc-400">
                            <div className="mb-1 text-zinc-500">Current</div>
                            <div className="flex flex-wrap gap-4">
                                <div>
                                    <span className="text-zinc-500">Player:</span> {editingActive.playerName}
                                </div>
                                <div>
                                    <span className="text-zinc-500">Package:</span> {editingActive.packageName}
                                </div>
                                <div>
                                    <span className="text-zinc-500">Duration:</span> {secondsToHuman(editingActive.duration)}
                                </div>
                            </div>
                        </Surface>
                    )}
                </div>
            </SlideOver>

            {/* SlideOver: Edit VIP Package (Enter to save supported) */}
            <SlideOver
                title={
                    editingPackage ? (
                        <div className="flex items-center gap-2">
                            <span className="font-medium">Edit VIP Package</span>
                            <span className="text-xs text-zinc-400">{editingPackage.name}</span>
                        </div>
                    ) : (
                        "Edit VIP Package"
                    )
                }
                open={!!editingPackage}
                onClose={() => setEditingPackage(null)}
                onSave={savePackageEditor}
            >
                <div className="space-y-4">
                    {editingPackage && (
                        <div>
                            <label className="mb-1 block text-xs text-zinc-400">VIP uniqueID</label>
                            <MainStringInput
                                value={editingPackage.name}
                                readOnly
                                className="w-full border-zinc-700 bg-zinc-900"
                                inputClassName="px-3 py-2 text-sm"
                            />
                        </div>
                    )}
                    <div className="grid grid-cols-1 gap-3">
                        <div>
                            <label className="mb-1 block text-xs text-zinc-400">Group</label>
                            <MainStringInput
                                value={pkgGroup}
                                placeholder="e.g. gvip"
                                onChange={setPkgGroup}
                                className="w-full border-zinc-700 bg-zinc-900" inputClassName="px-3 py-2 text-sm"
                            />
                        </div>

                        <div>
                            <label className="mb-1 block text-xs text-zinc-400">Priority</label>
                            <MainStringInput
                                type="number"
                                value={pkgPriority}
                                placeholder="e.g. 30"
                                onChange={(value) => setPkgPriority(value === "" ? "" : Number(value))}
                                className="w-full border-zinc-700 bg-zinc-900" inputClassName="px-3 py-2 text-sm"
                            />
                        </div>

                        <div>
                            <label className="mb-1 block text-xs text-zinc-400">Display Name</label>
                            <MainStringInput
                                value={pkgDisplayName}
                                placeholder="e.g. &#FFAA00&lGVIP"
                                onChange={setPkgDisplayName}
                                className="w-full border-zinc-700 bg-zinc-900" inputClassName="px-3 py-2 text-sm"
                            />
                            <div className="mt-1 text-[11px] text-zinc-500">
                                Minecraft colors, RGB and MiniMessage supported (e.g. &aGreen, &#FFAA00&lGVIP).
                                Press Enter to save.
                            </div>
                        </div>

                        <div>
                            <label className="mb-1 block text-xs text-zinc-400">Duration (seconds)</label>
                            <MainStringInput
                                type="number"
                                value={pkgDuration}
                                placeholder="e.g. 2592000 (30 days), 0 for permanent"
                                onChange={(value) => setPkgDuration(value === "" ? "" : Number(value))}
                                className="w-full border-zinc-700 bg-zinc-900" inputClassName="px-3 py-2 text-sm"
                            />
                        </div>
                    </div>

                    {editingPackage && (
                        <Surface className="rounded border border-zinc-800 bg-zinc-950 p-3 text-xs text-zinc-400">
                            <div className="mb-1 text-zinc-500">Preview</div>
                            <div className="flex items-center justify-between gap-3">
                                <div className="min-w-0">
                                    <div className="truncate font-medium">
                                        <McText text={pkgDisplayName || editingPackage.name} />
                                    </div>
                                    <div className="mt-1 text-xs text-zinc-400">
                                        <span className="mr-2 rounded bg-zinc-800 px-1.5 py-0.5">group: {pkgGroup || "-"}</span>
                                        <span className="mr-2 rounded bg-zinc-800 px-1.5 py-0.5">prio: {pkgPriority || 0}</span>
                                    </div>
                                </div>
                                <div className="text-right text-xs text-zinc-300">
                                    <div className="flex items-center gap-1.5">
                                        {Number(pkgDuration) === 0 ? <LuInfinity /> : <LuClock3 />}
                                        <span>{secondsToHuman(Number(pkgDuration) || 0)}</span>
                                    </div>
                                </div>
                            </div>
                        </Surface>
                    )}
                </div>
            </SlideOver>
        </div>
    );
}
