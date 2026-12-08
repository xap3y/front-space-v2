"use client";
import VideoUploadCompatibility from "@/components/VideoUploadCompatibility";
import VideoConversionControl from "@/components/VideoConversionControl";
import Surface from "@/components/ui/Surface";
import { Toggle } from "@/components/ui";

import { NativeButton, NativeDeleteButton } from "@/components/ui/NativeButton";


import { useEffect, useState, useRef } from "react";
import { useUser } from "@/hooks/useUser";
import { useRouter } from "next/navigation";
import { useDropzone } from "react-dropzone";
import axios, { CancelTokenSource } from "axios";
import { MdOutlineDelete } from "react-icons/md";
import { FaCheck, FaCopy, FaPlus, FaPen, FaLink, FaLock, FaLockOpen, FaEye, FaEyeSlash, FaTrash, FaUserSecret } from "react-icons/fa6";
import {FaExclamationTriangle, FaTimes, FaExternalLinkAlt} from "react-icons/fa";
import HoverDiv from "@/components/HoverDiv";
import { LoadingDot } from "@/components/GlobalComponents";
import LoadingPage from "@/components/LoadingPage";
import MainStringInput from "@/components/MainStringInput";
import { errorToast, infoToast, okToast, validateApiKey } from "@/lib/client";
import { useDebounce } from "@/hooks/useDebounce";
import {getApiUrl, getStorageUrl, purifyText, purifyTextStrict} from "@/lib/core";
import {generatePresignedPutUrl} from "@/lib/apiPoster";
import {apiErrorMessage} from "@/lib/apiError";

interface UploadItem {
    convertToH264?: boolean;
    id: string;
    file: File;
    realFileName: string;
    customName?: string; // ✅ NEW: Store custom name separately
    progress: number;
    speed: number;
    status: "pending" | "uploading" | "completed" | "error" | "cancelled";
    uploadedUrl?: string;
    error?: string;
    cancelToken?: CancelTokenSource;
}

interface UploadedFile {
    convertToH264?: boolean;
    uniqueId: string;
    fileName: string;
    originalFileName: string;
    fileType: string;
    size: number;
    uploadedAt: string;
    fileUrl: string;
}

interface FileRegisterRequest {
    items: {
        convertToH264?: boolean;
        uniqueId: string;
        fileName?: string;
        fileType: string;
        size: number;
        description?: string;
        password?: string;
        expiryDate?: number;
    }[];
    password?: string;
    description?: string;
    source?: string;
    anonymous?: boolean;
}

interface FileUploadResponse {
    error: boolean;
    packId: string;
    files: any[];
    totalFiles: number;
    totalSize: number;
    uploadTime: string;
}

interface AppendPackInfo {packId: string; totalFiles: number; totalSize: number; maxFiles: number | null; maxBytes: number | null}

const DEFAULT_MAX_FILES = 10;
const DEFAULT_MAX_PACK_SIZE = 1024 * 1024 * 1024 * 15;
type EffectiveFilePackLimits = {maxFiles: number | null; maxBytes: number | null};

export function FilesPageClient() {
    const { user, loadingUser } = useUser();
    const router = useRouter();

    const [uploadItems, setUploadItems] = useState<UploadItem[]>([]);
    const [fileName, setFileName] = useState<string>("");
    const [uploading, setUploading] = useState(false);
    const uploadingRef = useRef(false);
    const [uploadedFiles, setUploadedFiles] = useState<UploadedFile[]>([]);
    const [registrationError, setRegistrationError] = useState<string | null>(null);
    const [packId, setPackId] = useState<string | null>(null);
    const [appendPackId, setAppendPackId] = useState<string | null>(null);
    const [existingPackUsage, setExistingPackUsage] = useState({files: 0, bytes: 0});
    const [filePackLimits, setFilePackLimits] = useState<EffectiveFilePackLimits>({maxFiles: DEFAULT_MAX_FILES, maxBytes: DEFAULT_MAX_PACK_SIZE});

    const [apiKey, setApiKey] = useState<string>("");
    const [isKeyValid, setIsKeyValid] = useState<boolean | null>(null);
    const [isKeyValidating, setIsKeyValidating] = useState<boolean>(false);
    const [validatedApiKeyRole, setValidatedApiKeyRole] = useState<string | null>(null);
    const [isFocused, setIsFocused] = useState(false);

    const [editingId, setEditingId] = useState<string | null>(null);
    const [editingName, setEditingName] = useState<string>("");

    const [isPasswordProtected, setIsPasswordProtected] = useState(false);
    const [isAnonymous, setIsAnonymous] = useState(false);
    const [packPassword, setPackPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const effectiveRole = String(user?.role ?? validatedApiKeyRole ?? "").toUpperCase();
    const filePackLimitExempt = effectiveRole === "ADMIN" || effectiveRole === "OWNER";

    const uploadItemsRef = useRef<UploadItem[]>(uploadItems);
    const uploadedFilesRef = useRef<UploadedFile[]>(uploadedFiles);

    useEffect(() => {
        uploadItemsRef.current = uploadItems;
    }, [uploadItems]);

    useEffect(() => {
        uploadedFilesRef.current = uploadedFiles;
    }, [uploadedFiles]);

    const debouncedApiKey = useDebounce(apiKey, 1000);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const modalRef = useRef<HTMLDivElement>(null);
    const errorModalRef = useRef<HTMLDivElement>(null);

    const { getRootProps, getInputProps, isDragActive } = useDropzone({
        multiple: true,
        onDrop: (acceptedFiles) => {
            if (!isKeyValid || !apiKey) {
                return;
            }
            addFilesToQueue(acceptedFiles);
        },
    });

    const { getRootProps: getAddMoreRootProps, getInputProps: getAddMoreInputProps, isDragActive: isAddMoreDragActive } = useDropzone({
        multiple: true,
        onDrop: (acceptedFiles) => {
            if (!isKeyValid || !apiKey) {
                return;
            }
            addFilesToQueue(acceptedFiles);
        },
    });

    const addFilesToQueue = (files: File[]) => {
        const activeItems = uploadItems.filter(i => i.status !== "cancelled");
        const maxFiles = filePackLimits.maxFiles ?? Number.MAX_SAFE_INTEGER;
        const maxBytes = filePackLimits.maxBytes ?? Number.MAX_SAFE_INTEGER;
        const remainingSlots = maxFiles - existingPackUsage.files - activeItems.length;
        if (remainingSlots <= 0) {
            errorToast("Maximum " + maxFiles + " files allowed in one pack");
            return;
        }

        const queuedSize = existingPackUsage.bytes + activeItems.reduce((sum, item) => sum + item.file.size, 0);
        let addedSize = 0;
        const validFiles: File[] = [];

        for (const file of files) {
            if (queuedSize + addedSize + file.size > maxBytes) {
                errorToast(`This pack would exceed your maximum size of ${formatFileSize(maxBytes)}`);
                break;
            }

            addedSize += file.size;
            validFiles.push(file);
        }

        if (validFiles.length === 0) {
            errorToast("No valid files to upload");
            return;
        }

        const newItems: UploadItem[] = validFiles.slice(0, remainingSlots).map((file) => ({
            id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
            file,
            realFileName: file.name,
            customName: undefined, // ✅ NEW: No custom name initially
            progress: 0,
            speed: 0,
            status: "pending",
        }));

        setUploadItems((prev) => [...prev, ...newItems]);

        if (validFiles.length < files.length) {
            infoToast(`${validFiles.length} of ${files.length} files added`);
        }
    };
    // The paste listener is registered once per API key, so it reads the latest queue and limits through this ref.
    const addFilesToQueueRef = useRef(addFilesToQueue);
    addFilesToQueueRef.current = addFilesToQueue;

    useEffect(() => {
        if (!loadingUser && user && !apiKey) {
            setApiKey(user.apiKey);
            setIsKeyValid(true);
        }
    }, [loadingUser, user, router]);

    useEffect(() => {
        const target = new URLSearchParams(window.location.search).get("appendPack");
        if (target) setAppendPackId(target);
    }, []);

    useEffect(() => {
        if (!appendPackId || !isKeyValid || !apiKey) return;
        axios.get<AppendPackInfo>(`${getApiUrl()}/v1/files/packs/${encodeURIComponent(appendPackId)}/append-info`, {headers: {"x-api-key": apiKey}})
            .then(response => {
                setExistingPackUsage({files: response.data.totalFiles, bytes: response.data.totalSize});
                setFilePackLimits({maxFiles: response.data.maxFiles, maxBytes: response.data.maxBytes});
            })
            .catch(err => { errorToast(apiErrorMessage(err, "Could not load the target pack")); setAppendPackId(null); });
    }, [appendPackId, isKeyValid, apiKey]);

    useEffect(() => {
        if (!debouncedApiKey) {
            setIsKeyValid(null);
            setValidatedApiKeyRole(null);
            return;
        }

        setIsKeyValidating(true);

        const validateIt = async () => {
            const isValid = await validateApiKey(debouncedApiKey);

            if (typeof isValid == "boolean" && !isValid) {
                setIsKeyValid(false);
                setValidatedApiKeyRole(null);
            } else {
                setIsKeyValid(true);
                setValidatedApiKeyRole(typeof isValid === "object" && isValid ? String(isValid.role) : null);
            }

            setTimeout(() => {
                setIsKeyValidating(false);
            }, 100);
        };

        validateIt();
    }, [debouncedApiKey]);

    useEffect(() => {
        if (filePackLimitExempt) {
            setFilePackLimits({maxFiles: null, maxBytes: null});
            return;
        }
        if (!isKeyValid || !apiKey) {
            setFilePackLimits({maxFiles: DEFAULT_MAX_FILES, maxBytes: DEFAULT_MAX_PACK_SIZE});
            return;
        }
        axios.get(getApiUrl() + "/v1/limits/file-pack", {headers: {"x-api-key": apiKey}})
            .then(response => {
                const limits = response.data?.message;
                const maxFiles = limits?.maxFiles == null ? null : Number(limits.maxFiles);
                const maxBytes = limits?.maxBytes == null ? null : Number(limits.maxBytes);
                if ((maxFiles === null || Number.isFinite(maxFiles) && maxFiles > 0) && (maxBytes === null || Number.isFinite(maxBytes) && maxBytes > 0))
                    setFilePackLimits({maxFiles, maxBytes});
            })
            .catch(() => setFilePackLimits({maxFiles: DEFAULT_MAX_FILES, maxBytes: DEFAULT_MAX_PACK_SIZE}));
    }, [apiKey, filePackLimitExempt, isKeyValid]);

    useEffect(() => {
        const handlePaste = async (e: ClipboardEvent) => {
            if (!isKeyValid || !apiKey) {
                return;
            }
            // Files pasted mid-upload would be left pending and start a second pack.
            if (uploadingRef.current) return;

            if (!e.clipboardData || !e.clipboardData.items) return;

            const files: File[] = [];
            for (let i = 0; i < e.clipboardData.items.length; i++) {
                const item = e.clipboardData.items[i];
                if (item.kind === "file") {
                    const file = item.getAsFile();
                    if (file) {
                        files.push(file);
                    }
                }
            }

            if (files.length > 0) {
                addFilesToQueueRef.current(files);
                okToast(`${files.length} file(s) pasted`);
            }
        };

        window.addEventListener("paste", handlePaste);
        return () => {
            window.removeEventListener("paste", handlePaste);
        };
    }, [isKeyValid, apiKey]);

    useEffect(() => {
        const handleEscape = (e: KeyboardEvent) => {
            if (e.key === "Escape" && editingId) {
                setEditingId(null);
                setEditingName("");
            }
        };

        if (editingId) {
            window.addEventListener("keydown", handleEscape);
            return () => window.removeEventListener("keydown", handleEscape);
        }
    }, [editingId]);

    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (modalRef.current && !modalRef.current.contains(e.target as Node)) {
                setEditingId(null);
                setEditingName("");
            }
        };

        if (editingId) {
            document.addEventListener("mousedown", handleClickOutside);
            return () => document.removeEventListener("mousedown", handleClickOutside);
        }
    }, [editingId]);

    if (loadingUser) return <LoadingPage />;

    const handleRemoveFile = (id: string) => {
        setUploadItems((prev) => prev.filter((item) => item.id !== id));
    };

    const handleCancelItemUpload = (id: string) => {
        const item = uploadItems.find((i) => i.id === id);
        if (item?.cancelToken) {
            item.cancelToken.cancel("Upload cancelled by user");
        }
        setUploadItems((prev) =>
            prev.map((i) =>
                i.id === id ? { ...i, status: "cancelled" } : i
            )
        );
    };

    const handleCancelQueuedItem = (id: string) => {
        setUploadItems((prev) =>
            prev.map((i) =>
                i.id === id ? { ...i, status: "cancelled" } : i
            )
        );
    };

    const handleEditFile = (id: string) => {
        setEditingId(id);
        // ✅ CHANGED: Don't prefill with original name, start with empty
        setEditingName("");
    };

    const handleSaveEdit = () => {
        if (!editingName.trim()) {
            errorToast("File name cannot be empty");
            return;
        }

        // ✅ CHANGED: Store custom name separately, don't modify realFileName
        setUploadItems((prev) =>
            prev.map((i) =>
                i.id === editingId
                    ? { ...i, customName: editingName }
                    : i
            )
        );

        setEditingId(null);
        setEditingName("");
        okToast("File renamed");
    };

    const uploadFile = async (item: UploadItem) => {
        try {
            const cancelToken = axios.CancelToken.source();

            setUploadItems((prev) =>
                prev.map((i) =>
                    i.id === item.id
                        ? { ...i, status: "uploading", cancelToken }
                        : i
                )
            );

            let uid = fileName.trim();
            let filenameNew: string;
            let originalName = item.realFileName; // ✅ KEEP original name
            let extension = "";

            const split = originalName.split(".");
            if (split.length > 1) {
                extension = "." + split[split.length - 1];
            }

            const activeCount = uploadItemsRef.current.filter(i => i.status !== "cancelled").length;

            // ✅ UPDATED: Check for custom name first
            if (appendPackId) {
                filenameNew = `${Date.now()}-${crypto.randomUUID().replaceAll("-", "").slice(0, 16)}${extension}`;
            } else if (item.customName) {
                // File has custom name: use it
                filenameNew = item.customName + extension;
            } else if (activeCount === 1 && uid) {
                // Single file with global custom name provided
                filenameNew = uid + extension;
            } else {
                // Multiple files OR no custom name: always generate random name
                uid = `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
                filenameNew = uid + extension;
            }

            // Android pickers and unknown extensions give an empty type, and the API refuses types a browser
            // would run (HTML, SVG, scripts); both are stored as plain downloads.
            const contentType = !item.file.type || /html|xml|svg|javascript|ecmascript/i.test(item.file.type)
                ? "application/octet-stream" : item.file.type;
            const uploadUrl = await generatePresignedPutUrl(filenameNew, contentType, apiKey);

            if (uploadUrl.error || !uploadUrl.data || typeof uploadUrl.data !== "string") {
                setUploadItems((prev) =>
                    prev.map((i) =>
                        i.id === item.id
                            ? { ...i, status: "error", error: "Failed to get upload URL" }
                            : i
                    )
                );

                errorToast("Failed to get upload URL for " + item.realFileName);
                return null;
            }

            const startTime = performance.now();

            await axios.put(uploadUrl.data, item.file, {
                headers: {
                    "Content-Type": contentType,
                },
                onUploadProgress: (progressEvent) => {
                    const { loaded, total } = progressEvent;
                    if (!total) return;

                    const percent = (loaded / total) * 100;
                    const elapsedSec = (performance.now() - startTime) / 1000;
                    const speed = elapsedSec > 0 ? Math.round((loaded / elapsedSec) / 1024) : 0;

                    setUploadItems((prev) =>
                        prev.map((i) =>
                            i.id === item.id
                                ? { ...i, progress: Math.round(percent), speed }
                                : i
                        )
                    );
                },
                cancelToken: cancelToken.token,
            });

            const fileUrl = getStorageUrl() + "/files/" + filenameNew;

            setUploadItems((prev) =>
                prev.map((i) =>
                    i.id === item.id
                        ? { ...i, status: "completed", uploadedUrl: fileUrl, progress: 100 }
                        : i
                )
            );

            const newUploadedFile: UploadedFile = {
                convertToH264: item.convertToH264,
                uniqueId: filenameNew,
                fileName: filenameNew,
                originalFileName: originalName, // ✅ Keep original fileName
                fileType: contentType,
                size: item.file.size,
                uploadedAt: new Date().toLocaleString(),
                fileUrl,
            };

            setUploadedFiles((prev) => [...prev, newUploadedFile]);

            return newUploadedFile;
        } catch (err: any) {
            if (axios.isCancel(err)) {
                return;
            }

            const errorMessage = apiErrorMessage(err, "Failed to upload");
            setUploadItems((prev) =>
                prev.map((i) =>
                    i.id === item.id
                        ? { ...i, status: "error", error: errorMessage }
                        : i
                )
            );
            errorToast(errorMessage);
            return null;
        }
    };

    const registerFilesWithBackend = async (filesToRegister: UploadedFile[]) => {
        try {
            if (filesToRegister.length === 0) {
                errorToast("No files to register");
                return;
            }

            const registerRequest: FileRegisterRequest = {
                items: filesToRegister.map(file => ({
                    convertToH264: Boolean(file.convertToH264),
                    uniqueId: file.uniqueId,
                    fileName: file.originalFileName,
                    fileType: file.fileType || "application/octet-stream",
                    size: file.size,
                })),
                source: "PORTAL",
                password: isPasswordProtected && packPassword.trim() ? packPassword : undefined,
                anonymous: isAnonymous,
            };

            const response = await axios.post<FileUploadResponse>(
                appendPackId ? `${getApiUrl()}/v1/files/packs/${encodeURIComponent(appendPackId)}/append` : getApiUrl() + "/v1/files/register",
                registerRequest,
                {
                    headers: {
                        "x-api-key": apiKey,
                    },
                }
            );

            if (response.data && response.data.packId) {
                setPackId(response.data.packId);
            }

            return response.data;
        } catch (err: any) {
            const errorMessage = apiErrorMessage(err, "Failed to register files");
            setRegistrationError(errorMessage);
            errorToast("Registration failed: " + errorMessage);
            return null;
        }
    };

    const handleUpload = async () => {
        // Ref guard: state update is async, a fast second click would still see uploading=false.
        if (uploadingRef.current) return;
        uploadingRef.current = true;
        setUploading(true);
        try {
            await runUpload();
        } finally {
            uploadingRef.current = false;
            setUploading(false);
        }
    };

    const runUpload = async () => {
        const pendingItems = uploadItems.filter(i => i.status === "pending");

        if (pendingItems.length === 0) {
            errorToast("No files to upload (all cancelled)");
            return;
        }

        if (!apiKey || !isKeyValid) {
            errorToast("Please enter a valid API key");
            return;
        }

        if (!appendPackId && isPasswordProtected && !packPassword.trim()) {
            errorToast("Please enter a password");
            return;
        }

        try {
            const incoming = {count: pendingItems.length, bytes: pendingItems.reduce((sum, item) => sum + item.file.size, 0)};
            await axios.post(appendPackId
                    ? `${getApiUrl()}/v1/files/packs/${encodeURIComponent(appendPackId)}/append/preflight`
                    : getApiUrl() + "/v1/limits/preflight",
                appendPackId ? incoming : {type: "FILE", ...incoming}, {headers: {"x-api-key": apiKey}});
        } catch (err) {
            errorToast(apiErrorMessage(err, "This upload is not allowed"));
            return;
        }

        const successfullyUploaded: UploadedFile[] = [];

        for (const item of pendingItems) {
            const currentItemState = uploadItemsRef.current.find(i => i.id === item.id);

            if (currentItemState && currentItemState.status === "cancelled") {
                continue;
            }

            const uploadedFile = await uploadFile(item);

            if (uploadedFile) {
                successfullyUploaded.push(uploadedFile);
            }
        }

        if (successfullyUploaded.length > 0) {
            const registration = await registerFilesWithBackend(successfullyUploaded);
            if (registration) okToast(appendPackId ? "Files added to the pack!" : "All files uploaded and registered!");
        } else {
            errorToast("No files successfully uploaded to register.");
        }
    };

    const copyToClipboard = (text: string) => {
        navigator.clipboard.writeText(text);
        infoToast("Copied to clipboard!");
    };

    const formatFileSize = (bytes: number) => {
        if (bytes === 0) return "0 Bytes";
        const k = 1024;
        const sizes = ["Bytes", "KB", "MB", "GB"];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + " " + sizes[i];
    };

    const handleAddMore = () => {
        fileInputRef.current?.click();
    };

    const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = Array.from(e.target.files || []);
        if (files.length > 0) {
            addFilesToQueue(files);
        }
        if (fileInputRef.current) {
            fileInputRef.current.value = "";
        }
    };

    const activeItems = uploadItems.filter(i => i.status !== "cancelled");
    const isMultiple = activeItems.length > 1;
    const allCompleted = uploadItems.every((i) => i.status === "completed" || i.status === "error" || i.status === "cancelled");
    const canAddMore = (filePackLimits.maxFiles === null || existingPackUsage.files + activeItems.length < filePackLimits.maxFiles)
        && (filePackLimits.maxBytes === null || existingPackUsage.bytes + activeItems.reduce((sum, item) => sum + item.file.size, 0) < filePackLimits.maxBytes);

    const getPackUrl = () => {
        if (window.location.origin.includes("space.xap3y.eu")) {
            return `https://files.xap3y.eu/${packId}`;
        }
        return `${window.location.origin}/files/pack/${packId}`;
    };

    const getTotalUploadSize = () => {
        return uploadItems.reduce((acc, i) => acc + (i.status !== "cancelled" ? i.file.size : 0), 0);
    };

    const completedUploadSize = uploadedFiles.reduce((total, file) => total + file.size, 0);

    const resetUploader = () => {
        setUploadItems([]);
        setUploadedFiles([]);
        setFileName("");
        setRegistrationError(null);
        setPackId(null);
        setIsPasswordProtected(false);
        setIsAnonymous(false);
        setPackPassword("");
    };

    if (!uploading && allCompleted && uploadedFiles.length > 0) {
        return (
            <div className="flex min-h-screen items-center justify-center px-4 py-8">
                <Surface className="box-primary w-full max-w-xl overflow-hidden shadow-2xl">
                    <div className="space-y-5 p-5 sm:p-6">
                        <div className="flex items-start gap-3 border-b border-zinc-800 pb-5">
                            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded bg-emerald-500/15">
                                <FaCheck className="h-3.5 w-3.5 text-emerald-400" />
                            </div>
                            <div>
                                <h1 className="text-lg font-semibold text-white">{appendPackId ? "Files added" : "Upload complete"}</h1>
                                <p className="mt-1 text-xs text-zinc-500">
                                    {uploadedFiles.length} {uploadedFiles.length === 1 ? "file" : "files"} · {formatFileSize(completedUploadSize)} total
                                </p>
                            </div>
                        </div>

                        {/* Pack URL Section */}
                        {packId && (
                            <div className="space-y-2">
                                <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                        {isPasswordProtected ? (
                                            <FaLock className="w-4 h-4 text-yellow-400" />
                                        ) : (
                                            <FaLink className="w-4 h-4 text-blue-400" />
                                        )}
                                        <div>
                                            <p className="text-xs font-medium text-gray-300">Pack link</p>
                                            {isPasswordProtected && <p className="text-[10px] text-amber-400/80">Password protected</p>}
                                        </div>
                                    </div>
                                    <HoverDiv
                                        onClick={() => window.open(getPackUrl(), "_blank", "noopener,noreferrer")}
                                        className="h-8 w-8 !rounded-md !border !p-0"
                                        title="Open pack"
                                        aria-label="Open pack in a new tab"
                                        icon={<FaExternalLinkAlt className="h-3 w-3" />}
                                    />
                                </div>
                                <div className="flex gap-2">
                                    <MainStringInput
                                        type="url"
                                        value={getPackUrl()}
                                        readOnly
                                        aria-label="Pack URL"
                                        className="min-w-0 flex-1 !rounded-md !border-zinc-800 bg-black/40"
                                        inputClassName="!py-2.5 font-mono !text-xs"
                                    />
                                    <HoverDiv
                                        onClick={() => copyToClipboard(getPackUrl())}
                                        className="h-[42px] w-[42px] shrink-0 !rounded-md !border !p-0"
                                        title="Copy pack URL"
                                        aria-label="Copy pack URL"
                                        icon={<FaCopy className="h-3 w-3" />}
                                    />
                                </div>
                            </div>
                        )}

                        <div>
                            <div className="mb-2 flex items-center justify-between px-1">
                                <p className="text-xs font-medium text-zinc-300">Uploaded files</p>
                                <p className="text-[10px] tabular-nums text-zinc-500">{uploadedFiles.length} {uploadedFiles.length === 1 ? "item" : "items"}</p>
                            </div>
                            <div className="max-h-[290px] space-y-2 overflow-y-auto pr-1">
                                {uploadedFiles.map((file) => (
                                    <div key={file.uniqueId} className="flex items-center gap-3 rounded-lg border border-zinc-800 bg-black/25 p-3">
                                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-zinc-800/70 text-emerald-400">
                                            <FaCheck className="h-3.5 w-3.5" />
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <p className="truncate text-xs font-semibold text-zinc-100" title={file.originalFileName}>{file.originalFileName}</p>
                                            <p className="mt-0.5 text-[10px] tabular-nums text-zinc-500">{formatFileSize(file.size)}</p>
                                            {/\.mp4$/i.test(file.uniqueId) && (
                                                <VideoConversionControl kind="file" id={file.uniqueId} size={file.size} apiKey={apiKey} />
                                            )}
                                        </div>
                                        <HoverDiv
                                            onClick={() => copyToClipboard(file.fileUrl)}
                                            className="h-8 w-8 shrink-0 !rounded-md !border !p-0"
                                            title={`Copy URL for ${file.originalFileName}`}
                                            aria-label={`Copy URL for ${file.originalFileName}`}
                                            icon={<FaCopy className="h-3 w-3" />}
                                        />
                                        <HoverDiv
                                            onClick={() => window.open(file.fileUrl, "_blank", "noopener,noreferrer")}
                                            className="h-8 w-8 shrink-0 !rounded-md !border !p-0"
                                            title={`Open ${file.originalFileName}`}
                                            aria-label={`Open ${file.originalFileName} in a new tab`}
                                            icon={<FaExternalLinkAlt className="h-3 w-3" />}
                                        />
                                    </div>
                                ))}
                            </div>
                        </div>

                        <HoverDiv
                            onClick={resetUploader}
                            className="w-full py-3 text-sm font-semibold"
                            icon={<FaPlus className="h-4 w-4" />}
                        >
                            Upload More
                        </HoverDiv>
                    </div>
                </Surface>

                {/* Registration Error Modal */}
                {registrationError && (
                    <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
                        <Surface
                            ref={errorModalRef}
                            className="box-primary shadow-2xl w-full max-w-sm rounded-lg"
                        >
                            <div className="p-6 space-y-4">
                                <div className="flex items-center gap-3">
                                    <FaExclamationTriangle className="w-6 h-6 text-yellow-400" />
                                    <h2 className="text-xl font-bold text-white">Registration Failed</h2>
                                </div>

                                {registrationError && (
                                    <div className="bg-yellow-500/10 border border-yellow-500/30 rounded p-4">
                                        <p className="text-yellow-400 text-sm leading-relaxed">
                                            {registrationError}
                                        </p>
                                    </div>
                                )}

                                <div className="bg-orange-500/10 border border-orange-500/30 rounded p-4">
                                    <p className="text-orange-400 text-xs leading-relaxed">
                                        Your files have been uploaded to storage, but the tracking database registration failed.
                                        Your files will likely be automatically deleted in a few days due to the lack of tracking record.
                                        Please save your URLs and contact xap3y on discord
                                    </p>
                                </div>

                                <div className="flex gap-3">
                                    <NativeButton variant="primary"
                                        onClick={() => setRegistrationError(null)}
                                        className="flex-1 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded transition"
                                    >
                                        OK
                                    </NativeButton>
                                </div>
                            </div>
                        </Surface>
                    </div>
                )}
            </div>
        );
    }

    return (
        <>
            <div className="flex items-center justify-center min-h-screen px-4 py-8">
                <Surface className="box-primary shadow-2xl w-full max-w-md">
                    <div className="space-y-4 p-6">
                        <h1 className="text-2xl md:text-3xl font-bold text-center text-white">
                            {appendPackId ? "Add files to pack" : "File Uploader"}
                        </h1>

                        {/* Show effective pack limits */}
                        {activeItems.length === 0 && (
                            <p className="text-center text-xs text-gray-500">
                                {appendPackId && <span className="mr-1 font-mono text-blue-300">{appendPackId}</span>}
                                Max pack size: {filePackLimits.maxBytes === null ? "∞" : formatFileSize(filePackLimits.maxBytes)} • Max files: {filePackLimits.maxFiles ?? "∞"}
                            </p>
                        )}

                        {!user && (
                            <div className="flex items-center transition-all duration-300 ease-in-out">
                                <MainStringInput
                                    placeholder="API Key"
                                    value={apiKey}
                                    disabled={!!user || uploading || isKeyValidating || activeItems.length > 0}
                                    onChange={(value) => {
                                        setApiKey(purifyTextStrict(value.toLowerCase()));
                                        setIsKeyValid(null);
                                        setValidatedApiKeyRole(null);
                                    }}
                                    onFocus={() => {
                                        setTimeout(() => setIsFocused(true), 100);
                                    }}
                                    className={`lg:text-base text-xs w-full p-0 ${isFocused ? "text-dots" : ""} ${
                                        !!user || isKeyValid
                                            ? "border-lime-500 bg-lime-500 bg-opacity-10 text-dots"
                                            : ""
                                    } ${isKeyValid === false ? "border-red-400 bg-red-400 bg-opacity-5" : ""} ${
                                        uploading ? "disabled" : ""
                                    } ${activeItems.length > 0 ? "cursor-not-allowed opacity-60" : ""} ${
                                        !!user ? "cursor-not-allowed" : ""
                                    }`}
                                />

                                {isKeyValidating && <LoadingDot size={"w-10"} />}

                                {isKeyValid == true && !isKeyValidating && (
                                    <FaCheck className={"ml-2 w-6 h-6 text-lime-400"} />
                                )}
                            </div>
                        )}

                        {activeItems.length === 0 ? (
                            <div
                                {...getRootProps()}
                                className={`border-2 border-dashed p-8 text-center rounded-lg transition cursor-pointer ${
                                    isDragActive && isKeyValid
                                        ? "border-green-500 bg-green-500 bg-opacity-10"
                                        : "border-gray-600 hover:border-gray-500"
                                } ${uploading ? "opacity-50 cursor-not-allowed" : ""}`}
                            >
                                <input disabled={uploading || !isKeyValid} {...getInputProps()} />
                                <div className="flex flex-col items-center gap-3">
                                    <div>
                                        <p className="text-white font-semibold">
                                            Drag and drop files here
                                        </p>
                                        <p className="text-gray-400 text-sm">
                                            or click to select
                                        </p>
                                        <p className="text-gray-500 text-xs mt-2">
                                            Press Ctrl+V to paste files (max {filePackLimits.maxFiles ?? "∞"})
                                        </p>
                                    </div>
                                </div>
                            </div>
                        ) : (
                            <div
                                className={`space-y-2 ${isMultiple ? "max-h-[500px] overflow-y-auto" : ""}`}
                            >
                                {/* Show total upload size */}
                                <div className="bg-zinc-800/50 p-2 rounded text-xs">
                                    <div className="flex justify-between text-gray-400">
                                        <span>Total size:</span>
                                        <span className={filePackLimits.maxBytes !== null && getTotalUploadSize() > filePackLimits.maxBytes ? "text-red-400" : "text-gray-300"}>
                                            {formatFileSize(existingPackUsage.bytes + getTotalUploadSize())} / {filePackLimits.maxBytes === null ? "∞" : formatFileSize(filePackLimits.maxBytes)}
                                        </span>
                                    </div>
                                </div>

                                {uploadItems.map((item) => (
                                    <Surface
                                        key={item.id}
                                        className={`${
                                            isMultiple
                                                ? "p-2 box-primary text-xs"
                                                : "p-4 border-2 border-green-700 bg-green-700 bg-opacity-10 rounded-lg"
                                        } ${item.status === "cancelled" ? "opacity-50" : ""}`}
                                    >
                                        <div className="flex justify-between items-start gap-2">
                                            <div
                                                className={`min-w-0 flex-1 ${
                                                    isMultiple
                                                        ? "flex items-center justify-between gap-1"
                                                        : ""
                                                }`}
                                            >
                                                <div className="flex-1 min-w-0">
                                                    {/* ✅ CHANGED: Show customName if exists, otherwise show realFileName */}
                                                    {item.status !== "pending" && <p
                                                        className={`font-semibold truncate ${
                                                            isMultiple ? "text-gray-300" : "text-white"
                                                        } ${item.status === "cancelled" ? "line-through text-red-400" : ""}`}
                                                    >
                                                        {item.customName || item.realFileName}
                                                    </p>}
                                                    {item.status === "pending" && (
                                                        <VideoUploadCompatibility
                                                            fileName={item.customName || item.realFileName}
                                                            file={item.file}
                                                            checked={Boolean(item.convertToH264)}
                                                            disabled={uploading}
                                                            onChange={(convertToH264) => setUploadItems((current) => current.map((entry) =>
                                                                entry.id === item.id ? { ...entry, convertToH264 } : entry
                                                            ))}
                                                        />
                                                    )}
                                                    <p className={`text-gray-500 text-xs ${item.status === "cancelled" ? "line-through text-red-400" : ""}`}>
                                                        {!isMultiple ? formatFileSize(item.file.size) : "(" + formatFileSize(item.file.size) + ")"}
                                                    </p>
                                                </div>
                                            </div>

                                            {item.status === "cancelled" && (
                                                <div className="flex gap-1">
                                                    {/* No buttons for cancelled items */}
                                                </div>
                                            )}

                                            {!uploading && item.status === "pending" && (
                                                <div className="flex shrink-0 gap-1">
                                                    <NativeButton type="button"
                                                        onClick={() => handleEditFile(item.id)}
                                                        title="Edit file name"
                                                    >
                                                        <FaPen className="w-3 h-3" />
                                                    </NativeButton>
                                                    <NativeButton
                                                        onClick={() => handleRemoveFile(item.id)}
                                                        className="p-1 hover:bg-red-500 hover:bg-opacity-20 rounded transition"
                                                    >
                                                        <MdOutlineDelete className="w-4 h-4 text-red-500" />
                                                    </NativeButton>
                                                </div>
                                            )}

                                            {uploading && item.status === "uploading" && (
                                                <NativeButton
                                                    onClick={() => handleCancelItemUpload(item.id)}
                                                    className="p-1 hover:bg-red-500 hover:bg-opacity-20 rounded transition"
                                                >
                                                    <FaTimes className="w-4 h-4 text-red-500" />
                                                </NativeButton>
                                            )}

                                            {uploading && item.status === "pending" && (
                                                <NativeButton
                                                    onClick={() => handleCancelQueuedItem(item.id)}
                                                    className="p-1 hover:bg-orange-500 hover:bg-opacity-20 rounded transition"
                                                >
                                                    <FaTimes className="w-4 h-4 text-orange-400" />
                                                </NativeButton>
                                            )}

                                            {item.status === "completed" && item.uploadedUrl && (
                                                <NativeButton variant="primary"
                                                    onClick={() => copyToClipboard(item.uploadedUrl!)}
                                                    className="p-1 hover:bg-blue-500 hover:bg-opacity-20 rounded transition"
                                                >
                                                    <FaCopy className="w-4 h-4 text-blue-400" />
                                                </NativeButton>
                                            )}
                                        </div>

                                        {(item.status === "uploading" || item.status === "completed") && (
                                            <div className={`mt-2 ${isMultiple ? "space-y-1" : "space-y-2"}`}>
                                                <div className="flex justify-between text-xs">
                                                    <span className="text-gray-400">
                                                        {item.progress}%
                                                    </span>
                                                    <span className="text-gray-500">
                                                        {item.speed} KB/s
                                                    </span>
                                                </div>
                                                <div className="w-full h-2 bg-zinc-700 rounded-full overflow-hidden">
                                                    <div
                                                        className="h-full bg-gradient-to-r from-blue-500 to-blue-600 transition-all duration-300"
                                                        style={{ width: `${item.progress}%` }}
                                                    />
                                                </div>
                                            </div>
                                        )}

                                        {item.status === "error" && (
                                            <p className="text-red-400 text-xs mt-1">{item.error}</p>
                                        )}
                                    </Surface>
                                ))}

                                {canAddMore && !uploading && (
                                    <div
                                        {...getAddMoreRootProps()}
                                        className={`border-2 border-dashed p-3 rounded-lg transition cursor-pointer ${
                                            isAddMoreDragActive
                                                ? "border-blue-500 bg-blue-500 bg-opacity-10"
                                                : "border-gray-600 hover:border-gray-500"
                                        }`}
                                    >
                                        <input {...getAddMoreInputProps()} />
                                        <NativeButton
                                            onClick={handleAddMore}
                                            className="w-full text-gray-400 hover:text-gray-300 transition flex items-center justify-center gap-2 text-sm"
                                        >
                                            <FaPlus size={14} />
                                            Add More Files ({existingPackUsage.files + activeItems.length}/{filePackLimits.maxFiles ?? "∞"})
                                        </NativeButton>
                                    </div>
                                )}
                            </div>
                        )}

                        {activeItems.length > 0 && (
                            <>
                                {!appendPackId && <>{/* Password Protection Toggle */}
                                <div className="flex flex-col gap-3 border-t border-gray-700 pt-4">
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-2">
                                            {isPasswordProtected ? (
                                                <FaLock className="w-4 h-4 text-yellow-400" />
                                            ) : (
                                                <FaLockOpen className="w-4 h-4 text-gray-400" />
                                            )}
                                            <label className="text-sm text-gray-300">
                                                Password Protected
                                            </label>
                                        </div>

                                        {/* Toggle Switch */}
                                        <Toggle
                                            label="Password Protected"
                                            hideLabel
                                            checked={isPasswordProtected}
                                            onChange={(checked) => {
                                                setIsPasswordProtected(checked);
                                                if (!checked) {
                                                    setPackPassword("");
                                                }
                                            }}
                                            disabled={uploading}
                                        />
                                    </div>

                                    {/* Password Input - Animated */}
                                    <div
                                        className={`overflow-hidden transition-all duration-300 ease-in-out ${
                                            isPasswordProtected
                                                ? "max-h-20 opacity-100"
                                                : "max-h-0 opacity-0"
                                        }`}
                                    >
                                        <div className="relative">
                                            <div className="flex items-center gap-2">
                                            <MainStringInput
                                                type={showPassword ? "text" : "password"}
                                                id={"image"}
                                                autoComplete={"off"}
                                                value={packPassword}
                                                onChange={(e) => setPackPassword(purifyText(e))}
                                                placeholder="Enter pack password..."
                                                disabled={uploading}
                                                className="xl:text-base text-xs min-w-0 flex-1"
                                            />
                                            <NativeButton
                                                type="button"
                                                onClick={() => setShowPassword(!showPassword)}
                                                variant="ghost"
                                                className="shrink-0"
                                                title={showPassword ? "Hide password" : "Show password"}
                                            >
                                                {showPassword ? (
                                                    <FaEyeSlash className="w-3.5 h-3.5 text-gray-400" />
                                                ) : (
                                                    <FaEye className="w-3.5 h-3.5 text-gray-400" />
                                                )}
                                            </NativeButton>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* Anonymous Upload Toggle */}
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                        <FaUserSecret className={`w-4 h-4 ${isAnonymous ? "text-purple-400" : "text-gray-400"}`} />
                                        <label className="text-sm text-gray-300">
                                            Anonymous Upload
                                        </label>
                                    </div>

                                    <Toggle
                                        label="Anonymous Upload"
                                        hideLabel
                                        checked={isAnonymous}
                                        onChange={setIsAnonymous}
                                        disabled={uploading}
                                    />
                                </div></>}

                                <NativeButton variant="primary"
                                    onClick={handleUpload}
                                    disabled={uploading}
                                    className="w-full py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 disabled:opacity-50 text-white font-semibold rounded transition flex items-center justify-center gap-2"
                                >
                                    {uploading ? (
                                        <>
                                            <LoadingDot size="w-4" />
                                            Uploading...
                                        </>
                                    ) : (
                                        <>
                                            <FaCheck size={16} />
                                            {appendPackId ? "Add" : "Upload"} {activeItems.length > 1 ? `${activeItems.length} Files` : "File"}
                                        </>
                                    )}
                                </NativeButton>

                                {!uploading && (
                                    <NativeDeleteButton
                                        onClick={() => {
                                            setUploadItems([]);
                                            setFileName("");
                                        }}
                                        className="w-full py-3 bg-zinc-900 hover:bg-zinc-900/60 text-gray-200 font-semibold rounded transition flex items-center justify-center gap-2"
                                    >

                                        Clear
                                    </NativeDeleteButton>
                                )}
                            </>
                        )}
                    </div>
                </Surface>
            </div>

            {/* Edit Modal */}
            {editingId && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
                    <Surface
                        ref={modalRef}
                        className="box-primary shadow-2xl w-full max-w-sm rounded-lg"
                    >
                        <div className="p-6 space-y-4">
                            <h2 className="text-xl font-bold text-white">Rename File</h2>

                            <div className="space-y-2">
                                <label className="text-sm text-gray-300">New Slug</label>
                                <MainStringInput
                                    value={editingName}
                                    onChange={(e) => setEditingName(purifyText(e))}
                                    placeholder="Enter new slug..."
                                    className="xl:text-base text-xs w-full"
                                    autoFocus
                                />
                            </div>

                            <div className="flex gap-3">
                                <NativeButton variant="primary"
                                    onClick={handleSaveEdit}
                                    className="flex-1 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded transition"
                                >
                                    Save
                                </NativeButton>
                                <NativeButton
                                    onClick={() => {
                                        setEditingId(null);
                                        setEditingName("");
                                    }}
                                    className="flex-1 py-2 bg-gray-800 hover:bg-gray-700 text-gray-200 font-semibold rounded transition"
                                >
                                    Cancel
                                </NativeButton>
                            </div>
                        </div>
                    </Surface>
                </div>
            )}

            <input
                ref={fileInputRef}
                type="file"
                multiple
                onChange={handleFileInputChange}
                className="hidden"
            />
        </>
    );
}
