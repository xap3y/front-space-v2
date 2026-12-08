"use client";
import VideoConversionControl from "@/components/VideoConversionControl";
import { useUser } from "@/hooks/useUser";
import { versionedVideoUrl } from "@/lib/videoConversion";
import Surface from "@/components/ui/Surface";

import { NativeButton } from "@/components/ui/NativeButton";


import { useParams } from "next/navigation";
import { useEffect, useState, useRef } from "react";
import axios, {CancelTokenSource} from "axios";
import {FaLock, FaCheck, FaCopy, FaDownload, FaArrowLeft, FaEye, FaFileZipper} from "react-icons/fa6";
import { FaTimes, FaExternalLinkAlt } from "react-icons/fa";
import { LoadingDot } from "@/components/GlobalComponents";
import LoadingPage from "@/components/LoadingPage";
import MainStringInput from "@/components/MainStringInput";
import { errorToast, infoToast, okToast } from "@/lib/client";
import {getApiUrl, getR2VideoUrl, getStorageUrl} from "@/lib/core";
import {UserObjShort} from "@/types/user";
import HoverDiv from "@/components/HoverDiv";
import ResourceDeleteButton from "@/components/ResourceDeleteButton";

interface FileInfo {
    uniqueId: string;
    fileName: string;
    fileType: string;
    size: number;
    uploadTime: string;
    fileUrl?: string;
    location?: "R2" | "LOCAL" | "UNKNOWN" | null;
}

interface PackInfo {
    packId: string;
    description: string;
    totalFiles: number;
    totalSize: number;
    uploadTime: string;
    isPasswordProtected: boolean;
    hasAccess: boolean;
    canDelete: boolean;
    uploader: UserObjShort | null;
}

interface PackResponse {
    error: boolean;
    packId: string;
    files: FileInfo[];
    totalFiles: number;
    totalSize: number;
    uploadTime: string;
}

export function PackPageClient() {
    const { user } = useUser();
    const { uid } = useParams();
    const packId = uid as string;

    const [loading, setLoading] = useState(true);
    const [packInfo, setPackInfo] = useState<PackInfo | null>(null);
    const [files, setFiles] = useState<FileInfo[]>([]);
    const [password, setPassword] = useState("");
    const [passwordError, setPasswordError] = useState<string | null>(null);
    const [isFocused, setIsFocused] = useState(false);
    const [requiresPassword, setRequiresPassword] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [downloading, setDownloading] = useState(false);
    const [downloadProgress, setDownloadProgress] = useState(0);
    const [downloadError, setDownloadError] = useState<string | null>(null);
    const [previewFile, setPreviewFile] = useState<FileInfo | null>(null);
    const [videoVersion, setVideoVersion] = useState("");
    // Password that unlocked the pack; file and ZIP downloads must resend it.
    const [unlockedPassword, setUnlockedPassword] = useState("");

    const cancelTokenRef = useRef<CancelTokenSource | null>(null);
    const requestedPackRef = useRef<string | null>(null);

    const downloadFile = async (file: FileInfo) => {
        try {
            const response = await axios.post(
                `${getApiUrl()}/v1/files/pack/public/${packId}/file/${file.uniqueId}/download`,
                {password: unlockedPassword || password},
                {withCredentials: true}
            );
            window.location.assign(response.data.url);
        } catch (error: any) {
            errorToast(error.response?.data?.message || "Failed to download file");
        }
    };

    useEffect(() => {
        if (requestedPackRef.current === packId) {
            return;
        }
        requestedPackRef.current = packId;
        fetchPackInfo();
    }, [packId]);

    const fetchPackInfo = async () => {
        try {
            setLoading(true);
            const response = await axios.get(
                getApiUrl() + `/v1/files/pack/public/${packId}/info`, {withCredentials: true}
            );

            if (!response.data.error) {
                setPackInfo(response.data);
                if (response.data.isPasswordProtected && !response.data.hasAccess) {
                    setRequiresPassword(true);
                } else {
                    fetchPackFiles("");
                }
            }
        } catch (err: any) {
            const errorMsg =
                err.response?.data?.message ||
                err.message ||
                "Failed to load pack";
            setError(errorMsg);
            errorToast(errorMsg);
        } finally {
            setLoading(false);
        }
    };

    const fetchPackFiles = async (pwd: string = "") => {
        try {
            setLoading(true);
            const requestBody = pwd ? { password: pwd } : {};

            const response = await axios.post<PackResponse>(
                getApiUrl() + `/v1/files/pack/public/${packId}`, requestBody, {withCredentials: true}
            );

            if (!response.data.error) {
                setFiles(response.data.files);
                setPackInfo((prev) =>
                    prev
                        ? {
                            ...prev,
                            totalFiles: response.data.totalFiles,
                            totalSize: response.data.totalSize,
                        }
                        : null
                );
                setRequiresPassword(false);
                setPasswordError(null);
                setUnlockedPassword(pwd);
                setPassword("");
            }
        } catch (err: any) {
            const errorMsg =
                err.response?.data?.message ||
                err.message ||
                "Failed to load pack files";
            setPasswordError(errorMsg);
            errorToast(errorMsg);
        } finally {
            setLoading(false);
        }
    };

    const handlePasswordSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!password.trim()) {
            setPasswordError("Password cannot be empty");
            return;
        }

        await fetchPackFiles(password);
    };

    const handleDownloadZip = async () => {
        try {
            setDownloading(true);
            setDownloadProgress(0);
            setDownloadError(null);

            // Create cancel token for this request
            cancelTokenRef.current = axios.CancelToken.source();

            const requestBody = packInfo?.isPasswordProtected
                ? { password: unlockedPassword || password }
                : {};

            if (packInfo?.isPasswordProtected && !packInfo.hasAccess && !unlockedPassword && !password) {
                errorToast("Password required to download");
                setDownloading(false);
                return;
            }

            const response = await axios.post(
                getApiUrl() + `/v1/files/pack/public/${packId}/download/zip`,
                requestBody,
                {
                    responseType: 'blob',
                    withCredentials: true,
                    timeout: 600000, // 10 minutes
                    cancelToken: cancelTokenRef.current.token,
                    onDownloadProgress: (progressEvent) => {
                        if (progressEvent.total) {
                            const percentCompleted = Math.round(
                                (progressEvent.loaded * 100) / progressEvent.total
                            );
                            setDownloadProgress(percentCompleted);
                        }
                    },
                }
            );

            const url = window.URL.createObjectURL(new Blob([response.data]));
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', `pack-${packId}.zip`);
            document.body.appendChild(link);
            link.click();
            link.parentNode?.removeChild(link);
            window.URL.revokeObjectURL(url);

            okToast("Pack downloaded successfully!");
            setDownloadProgress(0);
        } catch (err: any) {
            if (axios.isCancel(err)) {
                setDownloadError("Download cancelled");
                errorToast("Download cancelled");
            } else {
                const errorMsg = err.response?.data?.message || "Failed to download pack";
                setDownloadError(errorMsg);
                errorToast(errorMsg);
            }
            setDownloadProgress(0);
        } finally {
            setDownloading(false);
            cancelTokenRef.current = null;
        }
    };

    const handleCancelDownload = () => {
        if (cancelTokenRef.current) {
            cancelTokenRef.current.cancel("Download cancelled by user");
            setDownloading(false);
            setDownloadProgress(0);
            setDownloadError("Download cancelled");
        }
    };

    const copyToClipboard = (text: string) => {
        const url = getStorageUrl() + "/files/" + text;
        navigator.clipboard.writeText(url);
        infoToast("File URL copied to clipboard");
    };

    const formatFileSize = (bytes: number) => {
        if (bytes === 0) return "0 Bytes";
        const k = 1024;
        const sizes = ["Bytes", "KB", "MB", "GB"];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return (
            Math.round((bytes / Math.pow(k, i)) * 100) / 100 +
            " " +
            sizes[i]
        );
    };

    const isMediaPreviewable = (fileType: string): boolean => {
        return /^(image\/(png|jpg|jpeg|gif|webp|svg)|video\/)/.test(fileType);
    };

    const isPdfOrDoc = (fileType: string): boolean => {
        return /^(application\/pdf|application\/msword|application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document)$/.test(fileType);
    };

    const getFileExtension = (fileName: string): string => {
        return fileName.split('.').pop()?.toLowerCase() || '';
    };

    const isMp3 = (file: FileInfo): boolean => {
        return file.fileType === "audio/mpeg" || file.fileType === "audio/mp3" || getFileExtension(file.fileName) === "mp3";
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-screen px-4 py-8 bg-primaryDottedSize bg-primaryDotted">
                <Surface className="box-primary shadow-2xl w-full max-w-2xl p-6 space-y-6 animate-pulse">
                    <div className="text-center space-y-2">
                        <div className="h-8 w-48 bg-zinc-700 rounded mx-auto" />
                        <div className="h-4 w-64 bg-zinc-800 rounded mx-auto" />
                        <div className="h-3.5 w-32 bg-zinc-800 rounded mx-auto" />
                    </div>

                    <div className="space-y-3">
                        {Array.from({ length: 4 }).map((_, idx) => (
                            <Surface key={idx} className="box-primary p-4 rounded-lg flex justify-between items-center gap-3 border border-white/5 bg-zinc-900/10">
                                <div className="flex-1 space-y-2 min-w-0">
                                    <div className="h-4 w-2/3 bg-zinc-700 rounded" />
                                    <div className="flex gap-2">
                                        <div className="h-3.5 w-16 bg-zinc-800 rounded" />
                                        <div className="h-3.5 w-20 bg-zinc-800 rounded" />
                                    </div>
                                </div>
                                <div className="flex gap-2">
                                    <div className="h-8 w-8 bg-zinc-800 rounded" />
                                    <div className="h-8 w-8 bg-zinc-800 rounded" />
                                    <div className="h-8 w-8 bg-zinc-800 rounded" />
                                </div>
                            </Surface>
                        ))}
                    </div>
                </Surface>
            </div>
        );
    }

    if (error) {
        return (
            <div className="flex items-center justify-center min-h-screen px-4 py-8">
                <Surface className="box-primary shadow-2xl w-full max-w-md">
                    <div className="space-y-6 p-6">
                        <div className="text-center">
                            <h1 className="text-2xl font-bold text-white">
                                Error
                            </h1>
                            <p className="text-gray-400 mt-4">{error}</p>
                        </div>

                        <a
                            href="/files"
                            className="w-full py-3 bg-zinc-900 hover:bg-zinc-900/60 text-gray-200 font-semibold rounded transition flex items-center justify-center gap-2"
                        >
                            <FaArrowLeft className="w-4 h-4" />
                            Back to Upload
                        </a>
                    </div>
                </Surface>
            </div>
        );
    }

    if (requiresPassword && packInfo) {
        return (
            <div className="flex items-center justify-center min-h-screen px-4 py-8">
                <Surface className="box-primary shadow-2xl w-full max-w-md">
                    <div className="space-y-6 p-6">
                        <div className="text-center">
                            <FaLock className="w-12 h-12 text-yellow-400 mx-auto mb-4" />
                            <h1 className="text-2xl font-bold text-white">
                                Password Protected
                            </h1>
                            <div className="mt-3 flex justify-center">
                                <ResourceDeleteButton kind="pack" id={String(packId)} canDelete={packInfo.canDelete} />
                            </div>
                            <p className="text-gray-400 mt-2">
                                {packInfo.description ||
                                    "This pack is password protected"}
                            </p>
                        </div>

                        <form onSubmit={handlePasswordSubmit} className="space-y-4">
                            <div>
                                <label className="text-sm text-gray-300 block mb-2">
                                    Enter Password
                                </label>
                                <MainStringInput
                                    type="password"
                                    autoComplete="off"
                                    id="image"
                                    value={password}
                                    onChange={(value) => {
                                        setPassword(value);
                                        setPasswordError(null);
                                    }}
                                    onFocus={() => {
                                        setTimeout(() => setIsFocused(true), 100);
                                    }}
                                    placeholder="Enter pack password..."
                                    className={`xl:text-base text-xs w-full ${isFocused ? "text-dots" : ""}`}
                                    autoFocus
                                />
                            </div>

                            {passwordError && (
                                <div className="p-3 bg-red-500/10 border border-red-500/30 rounded">
                                    <p className="text-red-400 text-sm">
                                        {passwordError}
                                    </p>
                                </div>
                            )}

                            <NativeButton variant="primary"
                                type="submit"
                                disabled={loading}
                                className="w-full py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 disabled:opacity-50 text-white font-semibold rounded transition flex items-center justify-center gap-2"
                            >
                                {loading ? (
                                    <>
                                        <LoadingDot size="w-4" />
                                        Unlocking...
                                    </>
                                ) : (
                                    <>
                                        <FaLock size={16} />
                                        Unlock Pack
                                    </>
                                )}
                            </NativeButton>
                        </form>

                        <a
                            href="/files"
                            className="w-full py-2 bg-zinc-900 hover:bg-zinc-900/60 text-gray-200 font-semibold rounded transition flex items-center justify-center gap-2 text-sm"
                        >
                            <FaArrowLeft className="w-3 h-3" />
                            Back to Upload
                        </a>
                    </div>
                </Surface>
            </div>
        );
    }

    if (!packInfo || files.length === 0) {
        return (
            <div className="flex items-center justify-center min-h-screen px-4 py-8">
                <Surface className="box-primary shadow-2xl w-full max-w-md">
                    <div className="space-y-6 p-6">
                        <div className="text-center">
                            <h1 className="text-2xl font-bold text-white">
                                No Files
                            </h1>
                            <p className="text-gray-400 mt-4">
                                This pack is empty
                            </p>
                        </div>

                        <a
                            href="/files"
                            className="w-full py-3 bg-zinc-900 hover:bg-zinc-900/60 text-gray-200 font-semibold rounded transition flex items-center justify-center gap-2"
                        >
                            <FaArrowLeft className="w-4 h-4" />
                            Back to Upload
                        </a>
                    </div>
                </Surface>
            </div>
        );
    }

    return (
        <div className="flex items-center justify-center min-h-screen px-4 py-8">
            <Surface className="box-primary shadow-2xl w-full max-w-2xl">
                <div className="space-y-6 p-6">
                    {/* Header */}
                    <div className="text-center">
                        <h1 className="text-3xl font-bold text-white">
                            File Pack
                        </h1>
                        <div className="mt-3 flex justify-center">
                            <ResourceDeleteButton kind="pack" id={String(packId)} canDelete={packInfo.canDelete} />
                        </div>
                        {packInfo.description && (
                            <p className="text-gray-400 mt-2">
                                {packInfo.description}
                            </p>
                        )}
                        <p className="text-gray-500 text-sm mt-1">
                            {packInfo.totalFiles} file(s) •{" "}
                            {formatFileSize(packInfo.totalSize)}
                        </p>
                        <p className="text-base text-gray-200 mt-2 flex items-center justify-center gap-2">
                            <span className="font-medium">Uploaded by</span>
                            {packInfo.uploader ? (
                                <a
                                    className="font-bold underline text-telegram hover:underline"
                                    href={`/profile/${packInfo.uploader.username}`}
                                >
                                    {packInfo.uploader.username}
                                </a>
                            ) : (
                                <span className="text-zinc-500">N/A</span>
                            )}
                        </p>
                    </div>

                    {/* Files List */}
                    <div className="space-y-3 max-h-[600px] overflow-y-auto">
                        {files.map((file, idx) => (
                            <Surface
                                key={idx}
                                className="box-primary p-4 rounded-lg hover:bg-opacity-80 transition"
                            >
                                <div className="flex justify-between items-start gap-3">
                                    <div className="flex-1 min-w-0">
                                        <p className="text-white font-semibold truncate">
                                            {file.fileName}
                                        </p>
                                        {/\.mp4$/i.test(file.uniqueId) && (
                                            <VideoConversionControl kind="file" id={file.uniqueId} size={file.size} apiKey={user?.apiKey} onComplete={setVideoVersion} />
                                        )}
                                        <div className="flex gap-2 mt-1 text-xs text-gray-400">
                                            <span>{formatFileSize(file.size)}</span>
                                            <span>•</span>
                                            <span>
                                                {new Date(
                                                    file.uploadTime
                                                ).toLocaleDateString()}
                                            </span>
                                        </div>
                                    </div>

                                    <div className="flex gap-1 flex-wrap justify-end">
                                        {/* Preview button for media/pdf/doc */}
                                        {(isMediaPreviewable(file.fileType) || isMp3(file) || isPdfOrDoc(file.fileType)) && (
                                            <NativeButton
                                                onClick={() => setPreviewFile(file)}
                                                className="p-2 hover:bg-purple-500 hover:bg-opacity-20 rounded transition"
                                                title="Preview"
                                            >
                                                <FaEye className="w-4 h-4 text-purple-400" />
                                            </NativeButton>
                                        )}

                                        {/* Open in new tab */}
                                        <a
                                            href={getStorageUrl() + "/files/" + file.uniqueId}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="p-2 hover:bg-cyan-500 hover:bg-opacity-20 rounded transition"
                                            title="Open"
                                        >
                                            <FaExternalLinkAlt className="w-4 h-4 text-cyan-400" />
                                        </a>

                                        {/* Copy URL */}
                                        <HoverDiv
                                            type="INFO"
                                            onClick={() =>
                                                copyToClipboard(file.uniqueId)
                                            }
                                            className="p-2 hover:bg-blue-500 hover:bg-opacity-20 rounded transition"
                                            title="Copy URL"
                                            aria-label="Copy URL"
                                            icon={<FaCopy className="w-4 h-4 text-blue-400" />}
                                        />

                                        {/* Download */}
                                        <HoverDiv
                                            type="INFO"
                                            onClick={() => downloadFile(file)}
                                            className="p-2 hover:bg-green-500 hover:bg-opacity-20 rounded transition"
                                            title="Download"
                                            icon={<FaDownload className="w-4 h-4 text-green-400" />}
                                        >
                                        </HoverDiv>
                                    </div>
                                </div>
                            </Surface>
                        ))}
                    </div>

                    {/* Download as ZIP button */}
                    {files.length > 1 && (
                        <NativeButton
                            onClick={handleDownloadZip}
                            disabled={downloading}
                            className="w-full py-3 bg-orange-600 hover:bg-orange-700 disabled:bg-gray-600 disabled:opacity-50 text-white font-semibold rounded transition flex items-center justify-center gap-2"
                        >
                            {downloading ? (
                                <>
                                    <LoadingDot size="w-4" />
                                    Preparing ({downloadProgress}%)...
                                </>
                            ) : (
                                <>
                                    <FaFileZipper className="w-4 h-4" />
                                    Download All as .zip
                                </>
                            )}
                        </NativeButton>
                    )}

                    {/* Download Progress Bar */}
                    {downloading && (
                        <div className="space-y-3">
                            <div className="w-full bg-gray-800 rounded-full h-3 overflow-hidden">
                                <div
                                    className="bg-gradient-to-r from-orange-500 to-orange-600 h-full transition-all duration-300"
                                    style={{ width: `${downloadProgress}%` }}
                                />
                            </div>
                            <div className="flex items-center justify-between text-xs text-gray-400">
                                <span>{downloadProgress}% complete</span>
                                <NativeButton
                                    onClick={handleCancelDownload}
                                    className="px-3 py-1 bg-red-600 hover:bg-red-700 text-white rounded transition flex items-center gap-1"
                                >
                                    <FaTimes className="w-3 h-3" />
                                    Cancel
                                </NativeButton>
                            </div>
                        </div>
                    )}

                    {/* Download Error */}
                    {downloadError && !downloading && (
                        <div className="p-3 bg-red-500/10 border border-red-500/30 rounded">
                            <p className="text-red-400 text-sm">
                                {downloadError}
                            </p>
                        </div>
                    )}

                    {/* Footer */}
                    <a
                        href="/files"
                        className="w-full py-2 bg-zinc-900 hover:bg-zinc-900/60 text-gray-200 font-semibold rounded transition flex items-center justify-center gap-2 text-sm"
                    >
                        <FaArrowLeft className="w-3 h-3" />
                        Back to Upload
                    </a>
                </div>

                {/* Preview Modal */}
                {previewFile && (
                    <div
                        className="fixed inset-0 flex items-center justify-center p-4 z-50"
                        onClick={() => setPreviewFile(null)}
                    >
                        <Surface
                            className="box-primary shadow-2xl w-full max-w-4xl min-h-[90vh] overflow-auto flex flex-col"
                            onClick={(e) => e.stopPropagation()}
                        >
                            {/* Modal Header */}
                            <div className="flex items-center justify-between p-4 border-b border-gray-700 sticky top-0">
                                <h2 className="text-white font-semibold truncate flex-1">
                                    {previewFile.fileName}
                                </h2>
                                <NativeButton
                                    onClick={() => setPreviewFile(null)}
                                    className="p-2 hover:bg-gray-800 rounded transition ml-4"
                                >
                                    <FaTimes className="w-5 h-5 text-white" />
                                </NativeButton>
                            </div>

                            {/* Modal Content */}
                            <div className="flex-1 flex items-center justify-center p-6 overflow-auto">
                                {(isMediaPreviewable(previewFile.fileType) || isMp3(previewFile)) && (
                                    isMp3(previewFile) ? (
                                        <audio
                                            src={getStorageUrl() + "/files/" + previewFile.uniqueId}
                                            controls
                                            preload="metadata"
                                            className="w-full max-w-2xl"
                                        >
                                            Your browser does not support MP3 playback.
                                        </audio>
                                    ) : previewFile.fileType.startsWith('image/') ? (
                                        <img
                                            src={getStorageUrl() + "/files/" + previewFile.uniqueId}
                                            alt={previewFile.fileName}
                                            className="max-w-full max-h-full object-contain rounded"
                                        />
                                    ) : previewFile.fileType.startsWith('video/') ? (
                                        <video
                                            src={versionedVideoUrl(previewFile.location === "R2" || previewFile.location == null
                                                ? getR2VideoUrl("files", previewFile.uniqueId)
                                                : getStorageUrl() + "/files/" + previewFile.uniqueId, videoVersion)}
                                            controls
                                            preload={previewFile.location === "R2" || previewFile.location == null ? "metadata" : "none"}
                                            playsInline
                                            className="max-h-full max-w-full rounded object-contain"
                                        >
                                            Your browser does not support the video tag.
                                        </video>
                                    ) : null
                                )}

                                {/* PDF Preview using iframe */}
                                {previewFile.fileType === 'application/pdf' && (
                                    <iframe
                                        src={`${getStorageUrl()}/files/${previewFile.uniqueId}#toolbar=1&navpanes=0&scrollbar=1`}
                                        className="w-full min-h-[70vh] rounded"
                                        title="PDF Preview"
                                    />
                                )}

                                {/* Word Document Preview - Using Office Online Viewer */}
                                {(previewFile.fileType === 'application/msword' ||
                                    previewFile.fileType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') && (
                                    <iframe
                                        src={`https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(getStorageUrl() + "/files/" + previewFile.uniqueId)}`}
                                        className="w-full min-h-[70vh] rounded"
                                        title="Document Preview"
                                    />
                                )}

                                {/* Fallback for unsupported preview */}
                                {!isMediaPreviewable(previewFile.fileType) && !isMp3(previewFile) && !isPdfOrDoc(previewFile.fileType) && (
                                    <div className="text-center">
                                        <p className="text-gray-400 mb-4">Preview not available for this file type</p>
                                        <a
                                            href={getStorageUrl() + "/files/" + previewFile.uniqueId}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded transition"
                                        >
                                            Download File
                                        </a>
                                    </div>
                                )}
                            </div>

                            {/* Modal Footer */}
                            <div className="flex gap-2 p-4 border-t border-gray-700 bg-black/90">
                                <a
                                    href={getStorageUrl() + "/files/" + previewFile.uniqueId}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="flex-1 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded transition flex items-center justify-center gap-2"
                                >
                                    <FaExternalLinkAlt className="w-4 h-4" />
                                    Open
                                </a>
                                <HoverDiv
                                    type="INFO"
                                    onClick={() => downloadFile(previewFile)}
                                    icon={<FaDownload className="w-4 h-4" />}
                                    className="flex-1 py-2 bg-green-600 hover:bg-green-700 text-white font-semibold rounded transition flex items-center justify-center gap-2"
                                >
                                    Download
                                </HoverDiv>
                            </div>
                        </Surface>
                    </div>
                )}
            </Surface>
        </div>
    );
}
