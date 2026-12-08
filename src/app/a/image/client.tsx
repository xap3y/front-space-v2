"use client";
import VideoUploadCompatibility from "@/components/VideoUploadCompatibility";
import Surface from "@/components/ui/Surface";

import { NativeButton } from "@/components/ui/NativeButton";


import React, {useEffect, useRef, useState} from "react";
import {useDropzone} from "react-dropzone";
import {useUser} from "@/hooks/useUser";
import {useTranslation} from "@/hooks/useTranslation";
import LanguageModel from "@/types/LanguageModel";
import {toast} from "react-toastify";
import {MdOutlineDelete} from "react-icons/md";
import {IoMdRefresh} from "react-icons/io";
import LoadingPage from "@/components/LoadingPage";
import {UploadedImage} from "@/types/image";
import {useRouter} from "next/navigation";
import {errorToast, infoToast, okToast, uploadImage, uploadImageBucket, validateApiKey} from "@/lib/client";
import {FaArrowUp, FaCheck} from "react-icons/fa6";
import {useServerDropdown} from "@/hooks/useServerDropdown";
import {CallServerEnum, callServers} from "@/config/global";
import {useServerPings} from "@/hooks/useServerPings";
import 'react-datepicker/dist/react-datepicker.css'
import {useIsMobile} from "@/hooks/utils";
import {useHoverCard} from "@/hooks/useHoverCard";
import {CallServer} from "@/types/core";
import {BetaBadge, LoadingDot} from "@/components/GlobalComponents";
import {canPreviewImage, extensionOf, getApiUrl, isVideoFile, UPLOAD_ACCEPT} from "@/lib/core";
import MediaImage from "@/components/MediaImage";
import {ErrorToast} from "@/components/ErrorToast";
import {useDebounce} from "@/hooks/useDebounce";
import MainStringInput from "@/components/MainStringInput";
import {UserObjShort} from "@/types/user";
import HoverDiv from "@/components/HoverDiv";
import FloatingHoverCard from "@/components/FloatingHoverCard";

export default function ImageUploader() {

    const [file, setFile] = useState<File | null>(null);
    const [convertVideo, setConvertVideo] = useState(false);
    const [filePreviewUrl, setFilePreviewUrl] = useState<string | null>(null);
    const [showTransparencyGrid, setShowTransparencyGrid] = useState(false);

    const [apiKey, setApiKey] = useState<string>("");

    const [isKeyValid, setIsKeyValid] = useState<boolean | null>(null);
    const [isKeyValidating, setIsKeyValidating] = useState<boolean>(false);
    const [apiKeyUser, setApiKeyUser] = useState<UserObjShort | null>(null);

    const debouncedApiKey = useDebounce(apiKey, 1000);

    const [password, setPassword] = useState<string>("");
    const [customUid, setCustomUid] = useState<string>("");
    const [uploadMaxSize, setUploadMaxSize] = useState<string>("");
    //const [expiryDate, setExpiryDate] = useState<string>("");
    const [expiryDate, setExpiryDate] = useState<Date | null>(null);
    const [description, setDescription] = useState<string>("");
    const [uploadSpeed, setUploadSpeed] = useState<number>(0);
    const [uploadError, setUploadError] = useState<string | null>(null);
    const [hoverServer, setHoverServer] = useState<CallServer | null>(null);

    const { user, loadingUser, error } = useUser();
    const lang: LanguageModel = useTranslation();

    //const [isDatePickerOpened, setDatePickerOpened] = useState<boolean>(false);

    const [isPingButtonClicked, setPingButtonClicked] = useState<boolean>(false);

    const [uploading, setUploading] = useState<boolean>(false);
    //const [withDescription, setWithDescription] = useState<boolean>(false);
    const [withPassword, setWithPassword] = useState<boolean>(true);
    const [isApiUp, setIsApiUp] = useState<boolean>(true);
    const [showAdvanced, setShowAdvanced] = useState(false);
    const [isFocused, setIsFocused] = useState(false);
    const [isFocusedPass, setIsFocusedPass] = useState(false);

    const [uploadProgress, setUploadProgress] = useState<number>(0);
    const [uploadedImage, setUploadedImage] = useState<UploadedImage | null>(null);

    const { selected, select, isOpen, toggle, status } = useServerDropdown();

    //const [customError, setCustomError] = useState<null | string>("test");

    const getDot = (url: string) => (
        <span className={`w-2 h-2 rounded-full ${status[url] ? "bg-green-500" : "bg-red-500"}`} />
    );

    const router = useRouter();

    const { pings, getServerPing } = useServerPings(callServers);

    const isMobile: boolean = useIsMobile();

    const {
        showCard,
        position,
        handleMouseEnter,
        handleMouseLeave,
        handleMouseMove,
    } = useHoverCard(isMobile);

    const cleanText = (text: string) => cleanVisibleText(text.replace(/[^\x20-\x7E]/g, ""));

    const cleanVisibleText = (text: string) => {
        if (text.length > 30) {
            return text.slice(0, 15) + "..." + text.slice(-10);
        }
        return text;
    }
    useEffect(() => {
        console.log("Expiry date changed:", expiryDate);
    }, [expiryDate])

    useEffect(() => {
        setShowTransparencyGrid(false);
        if (!file) {
            setFilePreviewUrl(null);
            return;
        }
        const objectUrl = URL.createObjectURL(file);
        setFilePreviewUrl(objectUrl);
        return () => URL.revokeObjectURL(objectUrl);
    }, [file]);

    const { getRootProps, getInputProps, isDragActive } = useDropzone({
        accept: UPLOAD_ACCEPT,
        multiple: false,
        onDrop: (acceptedFiles) => {
            setFile(acceptedFiles[0]);
        },
    });

    useEffect(() => {
        const handleClipboardPaste = (event: ClipboardEvent) => {
            if (uploading || !event.clipboardData) return;
            const clipboardFiles = Array.from(event.clipboardData.files);
            const itemFiles = Array.from(event.clipboardData.items)
                .filter(item => item.kind === "file")
                .map(item => item.getAsFile())
                .filter((item): item is File => item !== null);
            const pastedFile = [...clipboardFiles, ...itemFiles].find(item => item.type.startsWith("image/") || item.type.startsWith("video/"));
            if (!pastedFile) return;
            event.preventDefault();
            setFile(pastedFile);
            setUploadedImage(null);
            setUploadError(null);
            infoToast(`${pastedFile.type.startsWith("video/") ? "Video" : "Image"} pasted from clipboard`);
        };
        window.addEventListener("paste", handleClipboardPaste);
        return () => window.removeEventListener("paste", handleClipboardPaste);
    }, [uploading]);

    useEffect(() => {
        if (!debouncedApiKey) {
            setApiKeyUser(null);
            return;
        }

        setIsKeyValidating(true)

        const validateIt = async () => {
            const isValid = await validateApiKey(debouncedApiKey);

            if (typeof isValid == "boolean" && !isValid) {
                setIsKeyValid(false);
                setApiKeyUser(null);
            } else {
                setIsKeyValid(true);
                setApiKeyUser(isValid);
            }

            setTimeout(() => {
                setIsKeyValidating(false)
            }, 100);
        };

        validateIt();
    }, [debouncedApiKey]);

    const uploadAbortRef = useRef<AbortController | null>(null);

    const cancelUpload = () => {
        // Stop the request itself, otherwise the image would still be published and opened.
        uploadAbortRef.current?.abort();
        uploadAbortRef.current = null;
        submittingRef.current = false;
        setFile(null);
        setDescription("");
        setPassword("");
        setCustomUid("");
        setUploadedImage(null);
        setUploading(false);
        setUploadProgress(0);
        setUploadError(null);
        infoToast("Upload cancelled");
    }

    const handlePingButtonClick = () => {
        if (isPingButtonClicked) return;
        setPingButtonClicked(true);
        getServerPing();
        setTimeout(() => {
            setPingButtonClicked(false);
        }, 200)
    }

    const handleRemoveFile = () => {
        setFile(null);
    };

    const submit = async () => {
        if (!file || !apiKey) {
            return errorToast("Please fill all required fields!", 2000)
        }
        else if (withPassword && password.length > 0 && password.length < 3) {
            return errorToast("Password length is shorter then 3");
        }
        else if (customUid.length > 0 && customUid.length < 5) {
            return errorToast("Minimum length of Custom UID is 5");
        } else if (customUid.length > 0 && customUid.length > 8) {
            return errorToast("Maximum length of Custom UID is 8");
        }

        console.log("VALIDATING KEY")
        const isKeyValid = await validateApiKey(apiKey);

        if (!isKeyValid) {
            return errorToast("Invalid API key");
        }

        setShowAdvanced(false)
        setUploading(true)
        const formData: FormData = new FormData() as FormData;
        formData.append("file", file);
        formData.append("apiKey", apiKey);
        formData.append("source", "PORTAL");
        formData.append("convertToH264", String(convertVideo));

        if (withPassword && password.length > 2) formData.append("password", password)
        if (description) formData.append("desc", description)
        if (customUid && customUid.length > 5) formData.append("uniqueId", customUid)
        // check if expirYDate is after date.now()
        // The API takes the lifetime in milliseconds from now.
        if (expiryDate && expiryDate.getTime() > Date.now()) formData.append("expiryDate", String(expiryDate.getTime() - Date.now()));

        let uploadedImg;

        const fileExtension = file.name.split('.').pop()?.toLowerCase();

        let selectedCallServer;

        if ((fileExtension == "dng" || fileExtension == "heic" || fileExtension == "heif" || fileExtension == "svg") && selected.type == CallServerEnum.UNKNOWN) {
            selectedCallServer = callServers[callServers.length-1];
            infoToast("Using API call server for this file type", 500)
        } else if (selected.type == CallServerEnum.UNKNOWN) {
            selectedCallServer = callServers[1];
        } else {
            selectedCallServer = selected;
        }

        const abort = new AbortController();
        uploadAbortRef.current = abort;
        try {
          if (selectedCallServer.type == CallServerEnum.S3) {
            uploadedImg = await uploadImageBucket(formData, apiKey, selectedCallServer, (progress) => {
                setUploadProgress(progress);
            }, (speed) => {setUploadSpeed(speed)}, abort.signal);
          } else {
            uploadedImg = await uploadImage(formData, apiKey, selectedCallServer, (progress) => {
                setUploadProgress(progress);
            }, (speed) => {setUploadSpeed(speed)}, abort.signal);
          }
        } catch (err) {
            if (abort.signal.aborted) return;
            const message = err instanceof Error ? err.message : "Failed to upload image";
            setUploadError(message);
            errorToast(message);
            resetUpload();
            return;
        } finally {
            if (uploadAbortRef.current === abort) uploadAbortRef.current = null;
        }
        if (abort.signal.aborted) return;

        if (uploadedImg.uploader) uploadedImg.uploader.createdAt = new Date(uploadedImg.uploader.createdAt).toLocaleString()
        uploadedImg.uploadedAt = new Date(uploadedImg.uploadedAt).toLocaleString()

        console.log(uploadedImg)
        console.log(uploadedImage)
        //setUploadedImage(uploadedImg);

        okToast(lang.pages.portable_image.image_uploaded_alert);

        router.push(uploadedImg.urlSet.portalUrl)
        return true;
    };

    const submittingRef = useRef(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (submittingRef.current) return;
        submittingRef.current = true;
        setUploading(true);
        let navigating = false;
        try {
            navigating = (await submit()) === true;
        } finally {
            // Stay disabled while navigating to the uploaded image.
            if (!navigating) {
                submittingRef.current = false;
                setUploading(false);
            }
        }
    }

    useEffect(() => {
        if (!loadingUser && user) {
            setApiKey(user.apiKey);
        }
    }, [loadingUser, user]);

    useEffect(() => {
        if (!showAdvanced && isOpen) {
            toggle()
        }
    }, [showAdvanced, isOpen]);

    useEffect(() => {
        console.log("WITH PASS", withPassword)
    }, [withPassword]);

    const resetUpload = () => {
        setFile(null);
        setDescription("")
        setPassword("")
        setCustomUid("")
        setUploadedImage(null);
        setUploading(false)
        setUploadProgress(0);
    }

    useEffect(() => {
        const checkApi = async () => {
            try {
                console.log("[A] Checking API status...");
                const res = await fetch(getApiUrl() + "/status", { cache: "no-store" });
                setIsApiUp(res.ok);
            } catch {
                setIsApiUp(false);
            }
        };

        checkApi();
    }, []);

    const handleApiKeyChange = (key: string) => {
        setIsKeyValid(null)
        if (key.length == 6) {
            setUploadMaxSize("Maximum size: -1")
        } else {
            setUploadMaxSize("")
        }
    }

    const getServerPingTextColor = (ping: number | null) => {
        if (ping == null) {
            return "text-gray-500";
        } else if (ping < 200) {
            return "text-green-500";
        } else if (ping < 600) {
            return "text-yellow-500";
        } else {
            return "text-red-500";
        }
    }

    function formatDateToInputValue(d: Date | null): string {
        if (!d) return "";
        const pad = (n: number) => String(n).padStart(2, "0");
        const year = d.getFullYear();
        const month = pad(d.getMonth() + 1);
        const day = pad(d.getDate());
        const hours = pad(d.getHours());
        const minutes = pad(d.getMinutes());
        return `${year}-${month}-${day}T${hours}:${minutes}`; // "2025-08-19T18:55"
    }

    function parseInputValueToDate(v: string): Date | null {
        if (!v) return null;
        // new Date("YYYY-MM-DDTHH:MM") is interpreted as local time
        return new Date(v);
    }

    if (loadingUser) return <LoadingPage/>

    const finalUserRole = apiKeyUser ? apiKeyUser.role : user ? user.role : "GUEST";
    const isAdmin = finalUserRole == "ADMIN" || finalUserRole == "OWNER";
    const selectedFileExtension = file?.name.split(".").pop()?.toLowerCase() ?? "";
    const supportsTransparency = file?.type.startsWith("image/") && ["png", "apng", "webp", "gif", "avif", "svg", "tif", "tiff"].includes(selectedFileExtension);
    const transparencyGridStyle = showTransparencyGrid ? {
        backgroundColor: "#fff",
        backgroundImage: "linear-gradient(45deg,#d4d4d8 25%,transparent 25%),linear-gradient(-45deg,#d4d4d8 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#d4d4d8 75%),linear-gradient(-45deg,transparent 75%,#d4d4d8 75%)",
        backgroundSize: "18px 18px",
        backgroundPosition: "0 0,0 9px,9px -9px,-9px 0",
    } : undefined;

    return (
        <>
            {!isApiUp && (
                <ErrorToast type={"ERROR"} message={"MAIN API SERVER IS DOWN!"} />
            )}
            {!uploadedImage && (
                <form onSubmit={handleSubmit} className={`flex items-center justify-center bg-opacity-50 select-none md:px-0 px-1`}>
                    <Surface id={"test"} className={`${showAdvanced ? "xl:mt-10 mt-2" : "xl:mt-52 mt-32"} transition-all duration-500 ease-in-out md:p-6 p-2 box-primary shadow-lg w-full max-w-md xl:min-w-[550px]`}>
                        <div className="space-y-6">
                            <h1 className="text-2xl font-bold text-center">
                                {"Upload a Image"}
                            </h1>
                            {!file && (
                                <div
                                    {...getRootProps()}
                                    className={`border-2 border-dashed p-6 text-center rounded-lg ${uploading ? "cursor-not-allowed" : "cursor-pointer"} transition border-blue-500 ${
                                        isDragActive ? "border-lime-500 bg-primary_light" : "border-gray-300"
                                    }`}
                                >
                                    <input disabled={uploading} {...getInputProps()} />
                                    <div className="transition-all duration-200 ease-in-out flex flex-col items-center text-gray-300">
                                        <p className={`${isDragActive ? "text-gray-500" : ""} lg:text-base text-xs`}>{lang.pages.portable_image.drag_and_drop_text}</p>
                                        <p className="mt-1 text-[10px] text-zinc-500 lg:text-xs">or paste an image/video with Ctrl+V or Cmd+V</p>
                                        {/*<p className={`${(uploadMaxSize.length == 0) ? "opacity-0" : "opacity-80"} ${isDragActive ? "text-gray-500" : ""} duration-500 transition-all lg:text-base text-xs`}>{uploadMaxSize}</p>*/}
                                    </div>
                                </div>
                            )}
                            {file && (
                                <Surface className="overflow-hidden rounded-xl border-2 border-lime-700/80 bg-black/20">
                                    {filePreviewUrl && file.type.startsWith("image/") && canPreviewImage(extensionOf(file.name)) && <div style={transparencyGridStyle} className={`flex min-h-24 max-h-48 w-full items-center justify-center overflow-hidden border-b border-white/10 p-3 ${showTransparencyGrid ? "" : "bg-[radial-gradient(circle_at_center,rgba(255,255,255,.055),transparent_70%)]"}`}>
                                        <img src={filePreviewUrl} alt={`Preview of ${file.name}`} className="block h-auto max-h-40 w-auto max-w-full rounded-lg object-contain shadow-lg" />
                                    </div>}
                                    <div className="flex min-w-0 items-center justify-between gap-3 p-2.5">
                                        <div className="min-w-0">
                                            <VideoUploadCompatibility fileName={cleanText(file.name)} file={file} checked={convertVideo} onChange={setConvertVideo} disabled={uploading} />
                                            <span className="mt-0.5 block text-[10px] uppercase tracking-wider text-zinc-500">{file.type.startsWith("video/") || isVideoFile(extensionOf(file.name)) ? "Video" : "Image"} · {file.size < 1024 * 1024 ? `${Math.max(1, Math.round(file.size / 1024))} KB` : `${(file.size / 1024 / 1024).toFixed(1)} MB`}</span>
                                        </div>
                                        <NativeButton type="button" aria-label="Remove selected file" className="ml-2 shrink-0 rounded-lg p-1.5 transition hover:bg-red-500/10" onClick={handleRemoveFile}> <MdOutlineDelete className="h-6 w-6 text-red-500" /> </NativeButton>
                                    </div>
                                    {supportsTransparency && (
                                        <NativeButton type="button" layout="row" role="switch" aria-checked={showTransparencyGrid}
                                            onClick={() => setShowTransparencyGrid(value => !value)}
                                            className="group cursor-pointer focus-visible:-outline-offset-2"
                                        >
                                            <span className="flex items-center justify-between border-t border-white/10 px-2.5 py-2 text-[11px] text-zinc-400 group-hover:text-zinc-200">
                                                <span>Transparency grid</span>
                                                <span aria-hidden="true" className="relative h-6 w-11 shrink-0 rounded-full border border-zinc-700 bg-zinc-800 motion-safe:transition-colors group-aria-checked:border-blue-500 group-aria-checked:bg-blue-700">
                                                    <span className="absolute left-[3px] top-[3px] h-4 w-4 rounded-full bg-zinc-300 motion-safe:transition-transform group-aria-checked:translate-x-[19px] group-aria-checked:bg-white" />
                                                </span>
                                            </span>
                                        </NativeButton>
                                    )}
                                </Surface>
                            )}

                            {!user && (
                                <div className="flex items-center transition-all duration-300 ease-in-out">
                                    <MainStringInput
                                        placeholder={lang.global.api_key_input_placeholder}
                                        value={apiKey}
                                        type="password"
                                        disabled={uploading || isKeyValidating}
                                        onChange={(value) => {
                                            setApiKey(value.toLowerCase());
                                            handleApiKeyChange(value);
                                        }}
                                        onFocus={() => setTimeout(() => setIsFocused(true), 100)}
                                        className={`lg:text-base text-xs w-full p-0 ${isFocused ? "text-dots" : ""} ${isKeyValid ? "border-lime-500 bg-lime-500 bg-opacity-10 text-dots" : ""} ${isKeyValid === false ? "border-red-400 bg-red-400 bg-opacity-5" : ""}`}
                                    />
                                    {isKeyValidating && <LoadingDot size="w-10" />}
                                    {isKeyValid === true && !isKeyValidating && <FaCheck className="ml-2 w-6 h-6 text-lime-400" />}
                                </div>
                            )}

                            <div className={"flex flex-col gap-2 items-start"}>
                                <div className={"flex gap-3"}>
                                    <NativeButton
                                        type="button"
                                        onClick={() => {
                                            if (!uploading) setShowAdvanced(!showAdvanced)
                                        }}
                                        className="flex gap-2 items-center pl-2 text-sm text-primary-brighter hover:underline focus:outline-none"
                                    >
                                        {showAdvanced ? lang.global.hide_advanced_settings : lang.global.show_advanced_settings}

                                        <FaArrowUp
                                            className={`ml-auto transition-transform duration-500 ${showAdvanced ? "" : "rotate-180"}`}
                                            size={16}
                                            color={"white"}
                                            style={{ strokeWidth: 1.5 }}
                                        />
                                    </NativeButton>
                                </div>
                                <div
                                    className={`transition-all duration-500 w-full md:pl-2 pl-0 ${showAdvanced ? "overflow-visible max-h-[500px] mt-4" : "overflow-hidden max-h-0"}`}
                                >
                                    {/* TODO: LOCALE */}
                                    <span className={"text-gray-500 italic text-xs"}>Following fields are optional</span>
                                    <div className="flex gap-4 items-center mb-4 mt-2">
                                        <MainStringInput
                                            type="text"
                                            placeholder={lang.global.description}
                                            disabled={uploading}
                                            value={description}
                                            onChange={(e) => setDescription(e)}
                                            className="xl:text-base text-xs w-full"
                                        />
                                    </div>

                                    <div className="mb-4 flex justify-between items-center gap-4">
                                        <MainStringInput
                                            placeholder={lang.pages.login.password_placeholder}
                                            type={withPassword ? "text" : "password"}
                                            value={withPassword ? password : ""}
                                            disabled={uploading}
                                            onChange={(e) => setPassword(e)}
                                            onFocus={() => {
                                                setTimeout(() => setIsFocusedPass(true), 100);
                                            }}
                                            className={`xl:text-base text-xs w-full ${isFocusedPass ? "text-dots" : ""}`}
                                        />
                                    </div>

                                    <div className="mb-4 w-full">
                                        {/*<span>Expiry date</span>*/}
                                        {/*<input
                                        type="datetime-local"
                                        placeholder="Expiry Date"
                                        value={expiryDate}
                                        onChange={(e) => setExpiryDate(e.target.value)}
                                        disabled={uploading}
                                        min={new Date().toISOString().slice(0, 16)}
                                        className="xl:text-base max-w-full text-xs w-full p-3 border rounded bg-transparent focus:outline-none"
                                    />*/}

                                        {/*<DatePicker
                                        selected={expiryDate}
                                        onChange={(date: Date | null) => setExpiryDate(date)}
                                        minDate={new Date()}
                                        className="xl:text-base text-xs w-full p-3 border rounded bg-transparent focus:outline-none text-white border-zinc-600 placeholder-gray-400"
                                        dateFormat="yyyy-MM-dd"
                                    />*/}

                                        {/*<input
                                        type="text"
                                        placeholder="Select Expiry Date"
                                        readOnly
                                        value={expiryDate ? expiryDate.toLocaleString() : ''}
                                        onClick={handleInputClick} // Manually trigger open on input click
                                        className="w-full p-3 border rounded bg-transparent focus:outline-none text-white"
                                        id="expiry-date"
                                    />*/}

                                        {/*<div className={`cursor-pointer xl:text-base flex gap-4 text-xs border rounded w-full p-3 ${isDatePickerOpened ? "hidden" : ""}`} onClick={() => {
                                            setDatePickerOpened(!isDatePickerOpened)
                                        }}>
                                            {expiryDate ?
                                                <>
                                                    <span>{expiryDate.toLocaleString()}</span>
                                                </> :
                                                <>
                                                    <span className={`text-gray-400`}>Select Expiry Date</span>
                                                </>
                                            }
                                        </div>

                                        <div className={`cursor-pointer xl:text-base text-xs border rounded w-full p-3 ${isDatePickerOpened ? "" : "hidden"}`} onClick={() => {
                                            setDatePickerOpened(false)
                                        }}>
                                            <span className={`text-gray-400`}>Select Expiry Date</span>
                                        </div>

                                        {
                                            isDatePickerOpened && (
                                                <DatePicker
                                                    selected={expiryDate}
                                                    open={true}
                                                    //onCalendarClose={() => setDatePickerOpened(false)}
                                                    onSelect={() => setDatePickerOpened(false)}
                                                    onChange={(date: Date | null) => setExpiryDate(date)}
                                                    onClickOutside={() => setDatePickerOpened(false)}
                                                    showTimeSelect
                                                    dateFormat="Pp"
                                                    className="hidden"
                                                    minDate={new Date()}
                                                    placeholderText="Expiry date"
                                                    wrapperClassName={"w-full hidden"}
                                                />
                                            )
                                        }*/}

                                    </div>

                                    <div className={`mb-4 flex justify-between items-center gap-4 ${isAdmin ? "" : "hidden"}`}>
                                        <MainStringInput
                                            type="text"
                                            placeholder="Custom UID"
                                            value={customUid}
                                            disabled={uploading}
                                            onChange={(e) => setCustomUid(e)}
                                            className={`xl:text-base text-xs w-full`}
                                        />
                                    </div>

                                    <div className="mb-4 flex flex-col justify-between">
                                        <p className={"opacity-40 pl-0.5 italic text-xs"}>Expiration date:</p>
                                        <MainStringInput
                                            type="datetime-local"
                                            placeholder="Expiry Date"
                                            value={formatDateToInputValue(expiryDate)}
                                            onChange={(e) => {
                                                const d = parseInputValueToDate(e);
                                                setExpiryDate(d);
                                            }}
                                            disabled={uploading}
                                            min={formatDateToInputValue(new Date())}
                                            className="xl:text-base text-xs w-full" />
                                    </div>

                                    <div
                                        className={"flex justify-center lg:flex-row flex-col items-center lg:gap-2 gap-1 w-full"}
                                        onMouseMove={handleMouseMove}
                                    >

                                        <div className={"flex flex-row gap-4"}>
                                            {isMobile && (<BetaBadge />)}
                                            <span>Call server:</span>
                                        </div>


                                        <div className={"flex items-center gap-1"}>
                                            <div className="relative w-52 shrink-0 overflow-visible text-white">
                                                <NativeButton
                                                    type="button"
                                                    onClick={() => {
                                                        if (!uploading) toggle()
                                                    }}
                                                    className="w-full flex items-center justify-between px-2 py-2 text-xs box-primary"
                                                >
                                                    <div className="flex items-center gap-2 truncate">
                                                        {selected.flag && <img src={selected.flag} alt={""} className="w-4 h-3" />}
                                                        {selected.flag && getDot(selected.url)}
                                                        <span className="truncate">{selected.name}</span>
                                                    </div>
                                                    <svg
                                                        className={`w-3 h-3 transition-transform ${isOpen ? "rotate-180" : ""}`}
                                                        fill="none"
                                                        stroke="currentColor"
                                                        viewBox="0 0 24 24"
                                                    >
                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                                                    </svg>
                                                </NativeButton>

                                                {isOpen && <Surface
                                                    className="absolute left-0 top-full mt-1 w-full z-50 overflow-hidden border"
                                                >
                                                    {callServers.map(server => (
                                                        <NativeButton
                                                            layout="row"
                                                            type="button"
                                                            key={server.url}
                                                            onClick={() => {
                                                                setHoverServer(null);
                                                                handleMouseLeave();
                                                                select(server);
                                                            }}
                                                            onMouseEnter={() => {
                                                                setHoverServer(server)
                                                                handleMouseEnter()
                                                            }}
                                                            onMouseLeave={() => {
                                                                setHoverServer(null)
                                                                handleMouseLeave()
                                                            }}
                                                            className="w-full !px-2 !py-1 text-left text-xs hover:bg-zinc-700 !flex items-center !justify-between gap-2"
                                                        >
                                                            <div className="flex items-center gap-2 truncate">
                                                                {server.flag && <img src={server.flag} alt={""} className="w-4 h-3" />}
                                                                {(server.flag && pings[server.url]) ? getDot(server.url) : (server.flag) && (<span className={`w-2 h-2 rounded-full bg-gray-600`}></span>)}
                                                                {(server.name == "Automatic") ? <div className="mr-1 w-1 h-1"></div> : <></>}
                                                                <span className={`truncate ${(selected.name == server.name) ? "font-bold" : ""}`}>{server.name}</span>
                                                            </div>
                                                            {server.flag && (
                                                                <div className={`text-gray-400 ${getServerPingTextColor(pings[server.url])} min-w-[40px] text-right text-[11px]`}>
                                                                    {
                                                                        status[server.url] ? (
                                                                            (pings[server.url] != null) ? `${pings[server.url]}ms` : "..."
                                                                        ) : (
                                                                            "N/A"
                                                                        )
                                                                    }
                                                                </div>
                                                            )}
                                                        </NativeButton>
                                                    ))}
                                                </Surface>}
                                            </div>

                                            <IoMdRefresh onClick={handlePingButtonClick} className={`w-[25px] h-[25px] cursor-pointer rounded-full ${isPingButtonClicked ? "rotate-180" : ""} ${isMobile ? "" : "hover:bg-white hover:bg-opacity-10"} duration-150`} />
                                        </div>
                                        {!isMobile && (<BetaBadge />)}
                                    </div>
                                </div>
                            </div>

                            {!uploading ? (
                                <NativeButton variant="primary" type="submit" disabled={uploading} className="w-full duration-200 bg-blue-500 hover:bg-blue-600 border-2 border-blue-600 text-white p-2 rounded">
                                    {lang.pages.portable_image.button_text}
                                </NativeButton>) : (
                                <>
                                    {/*<div className={"flex items-center justify-center"}>
                                        <OrbitProgress color="#32cd32" variant={"dotted"} size={"small"} text="" textColor=""/>
                                    </div>*/}
                                </>
                            )}


                            {uploading && (
                                <>
                                    <div className={"mt-4 flex flex-col gap-2"}>
                                        <span>
                                            {uploadSpeed + " Kb/s"}
                                        </span>
                                        <div className="">
                                            <p>{lang.pages.portable_image.upload_progress} {uploadProgress}%</p>
                                            <div className={"flex flex-row gap-2"}>
                                                <div className="w-full bg-gray-300 rounded h-4">
                                                    <div
                                                        className="bg-blue-500 h-4 rounded"
                                                        style={{ width: `${uploadProgress}%` }}
                                                    />
                                                </div>
                                                <LoadingDot />
                                            </div>
                                        </div>
                                    </div>
                                    { uploadProgress < 100 && (
                                        <NativeButton onClick={cancelUpload} type="submit" disabled={!uploading} className="w-full duration-200 bg-red-600 hover:bg-red-700 border-red-800 border-2 text-white p-2 rounded">
                                            {lang.global.cancel || "Cancel"}
                                        </NativeButton>
                                    )}
                                </>
                            )}
                        </div>
                    </Surface>
                </form>
            )}

            {/*{uploadedImage && (
                <>
                    <div className="fixed inset-0 flex items-center justify-center bg-black bg-opacity-50">
                        <div className="p-6 rounded shadow-lg w-full max-w-md">
                            <div className="space-y-4">
                                {isVideoFile(uploadedImage.type) ? (
                                    <>
                                        <video className={"max-h-[600px] rounded-lg"} controls>
                                            <source src={uploadedImage.urlSet.rawUrl} type="video/mp4" />
                                            Your browser does not support the video tag.
                                        </video>
                                    </>

                                ) : <MediaImage type={uploadedImage.type} src={uploadedImage.urlSet.rawUrl} alt={uploadedImage.uniqueId} className={"w-full rounded-lg"} />}

                                <div className="flex justify-between items-center p-2 border-2 border-primary_light rounded-lg">
                                    <span>{uploadedImage.urlSet.shortUrl}</span>
                                    <div className={"flex"}>
                                        <button onClick={() => copyToClipboard(uploadedImage.urlSet.shortUrl || uploadedImage.urlSet.portalUrl)}> <IoMdClipboard className={"w-6 h-6 hover:text-telegram duration-200"} /> </button>
                                        <button className={"ml-3"} onClick={resetUpload}> <MdOutlineDelete className={"w-6 h-6 hover:text-red-600 duration-200"} /> </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </>
            )}*/}

            <a href={"/i"} className={"xl:text-base text-xs fixed bottom-6 left-4 z-50 flex text-telegram underline opacity-50"}>
                Image finder {">"}
            </a>

            <FloatingHoverCard open={showCard && isOpen && hoverServer !== null} position={position}>
                {isOpen && hoverServer && (
                    <div className={"flex flex-col"}>
                        <div className={"flex items-center gap-2"}>
                            {hoverServer.flag && <img src={hoverServer.flag} alt={""} className="w-4 h-3" />}
                            <span className={"text-sm font-bold"}>{hoverServer.name}</span>
                            {hoverServer.flag && getDot(hoverServer.url)}
                        </div>

                        <div className={"flex items-center gap-2"}>
                            {
                                hoverServer.name == "Automatic" ? (
                                    <>
                                        <span className={"text-xs text-gray-400"}>
                                            Automatically uses the best server with best response time
                                        </span>
                                    </>
                                ) : (
                                    <>
                                        <span className={`text-xs ${getServerPingTextColor(pings[hoverServer.url])}`}>
                                            {status[hoverServer.url] ? (
                                                (pings[hoverServer.url] != null) ? `${pings[hoverServer.url]}ms` : "..."
                                            ) : (
                                                "N/A"
                                            )}
                                        </span>
                                    </>
                                )
                            }
                        </div>
                    </div>
                )}
            </FloatingHoverCard>
        </>
    )
}
