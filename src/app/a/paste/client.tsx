"use client";
import Surface from "@/components/ui/Surface";

import { NativeButton } from "@/components/ui/NativeButton";


import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useUser } from "@/hooks/useUser";
import { useTranslation } from "@/hooks/useTranslation";
import LoadingPage from "@/components/LoadingPage";
import {errorToast, okToast, validateApiKey} from "@/lib/client";
import {apiErrorMessage, responseErrorMessage} from "@/lib/apiError";
import { getApiUrl } from "@/lib/core";
import { ErrorToast } from "@/components/ErrorToast";
import { LoadingDot } from "@/components/GlobalComponents";
import { FaCheck } from "react-icons/fa6";
import { useDebounce } from "@/hooks/useDebounce";
import MainStringInput from "@/components/MainStringInput";
import {UserObjShort} from "@/types/user";

export default function PasteCreator() {
    const router = useRouter();
    const { user, loadingUser } = useUser();
    const lang = useTranslation();

    const [isApiUp, setIsApiUp] = useState(true);

    const [apiKey, setApiKey] = useState("");
    const [isKeyValid, setIsKeyValid] = useState<boolean | null>(null);
    const [isKeyValidating, setIsKeyValidating] = useState(false);
    const debouncedApiKey = useDebounce(apiKey, 800);

    const [title, setTitle] = useState("");
    const [uniqueIdField, setUniqueId] = useState("");
    const [content, setContent] = useState("");

    const [creating, setCreating] = useState(false);

    const [isFocused, setIsFocused] = useState(false);
    const [apiKeyUser, setApiKeyUser] = useState<UserObjShort | null>(null);

    useEffect(() => {
        if (!loadingUser && user?.apiKey) {
            setApiKey(user.apiKey);
            setIsKeyValid(true);
        }
    }, [loadingUser, user]);

    useEffect(() => {
        const checkApi = async () => {
            try {
                const res = await fetch(getApiUrl() + "/status", { cache: "no-store" });
                setIsApiUp(res.ok);
            } catch {
                setIsApiUp(false);
            }
        };
        checkApi();
    }, []);

    useEffect(() => {
        if (!debouncedApiKey || user?.apiKey) return;
        setIsKeyValidating(true);
        const validate = async () => {
            try {
                const ok = await validateApiKey(debouncedApiKey);

                if (typeof ok == "boolean") {
                    setIsKeyValid(false);
                    setApiKeyUser(null);
                } else {
                    setIsKeyValid(true);
                    setApiKeyUser(ok);
                }

            } finally {
                setTimeout(() => setIsKeyValidating(false), 100);
            }
        };
        validate();
    }, [debouncedApiKey, user]);

    const submittingRef = useRef(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (submittingRef.current) return;
        submittingRef.current = true;
        setCreating(true);
        let navigating = false;
        try {
            navigating = (await submit()) === true;
        } finally {
            // Stay disabled while navigating to the created paste.
            if (!navigating) {
                submittingRef.current = false;
                setCreating(false);
            }
        }
    };

    const submit = async () => {
        if (creating) return;
        const effectiveKey = user?.apiKey || apiKey?.trim();

        if (!title.trim() || !content.trim()) {
            return errorToast("Please provide both title and content.", 2000);
        }
        if (!effectiveKey) {
            return errorToast("API key is required.", 2000);
        }

        setCreating(true);

        try {
            if (!await validateApiKey(effectiveKey)) {
                setIsKeyValid(false);
                throw new Error("Invalid API key.");
            }

            const res = await fetch(getApiUrl() + "/v1/paste/create", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "X-Api-Key": effectiveKey
                },
                cache: "no-store",
                credentials: "include",
                body: JSON.stringify({
                    title: title.trim(),
                    text: content.trim(),
                    uniqueId: uniqueIdField.trim() || undefined,
                    source: "PORTAL",
                }),
            });

            if (!res.ok) {
                throw new Error(await responseErrorMessage(res, "Failed to create paste."));
            }

            const data = await res.json();
            const uniqueId =
                data?.uniqueId ||
                data?.uid ||
                data?.id ||
                data?.paste?.uniqueId ||
                data?.result?.uniqueId;

            if (!uniqueId) {
                throw new Error("Paste created, but uniqueId was not returned.");
            }

            okToast("Paste created successfully!", 1200);
            router.push(`/p/${uniqueId}`);
            return true;
        } catch (error) {
            setCreating(false);
            errorToast(apiErrorMessage(error, "Failed to create paste."));
        }
    };

    if (loadingUser) return <LoadingPage />;

    const finalUserRole = apiKeyUser ? apiKeyUser.role : user ? user.role : "GUEST";
    const isAdmin = finalUserRole == "ADMIN" || finalUserRole == "OWNER";

    return (
        <>
            {!isApiUp && <ErrorToast type="ERROR" message="MAIN API SERVER IS DOWN!" />}

            <form onSubmit={handleSubmit} className="flex items-center justify-center bg-opacity-50 select-none">
                <Surface className={`xl:mt-40 mt-28 transition-all duration-500 ease-in-out p-6 box-primary shadow-lg w-full max-w-md xl:min-w-[550px]`}>
                    <div className="space-y-6">

                        <h1 className="text-2xl font-bold text-center">
                            {"Create a New Paste"}
                        </h1>

                        <div className={"flex flex-col gap-4"}>
                            {/* Title */}
                            <MainStringInput
                                placeholder={"Title"}
                                value={title}
                                disabled={creating}
                                onChange={(value) => setTitle(value)}
                                className="xl:text-base text-xs w-full"
                            />

                            {/* Custom UID */}
                            <div
                                className={`transition-[max-height,opacity,transform] duration-500 ease-in-out ${
                                    isAdmin
                                        ? "max-h-32 opacity-100 translate-y-0"
                                        : "max-h-0 opacity-0 -translate-y-1 pointer-events-none"
                                }`}
                            >
                                <MainStringInput
                                    placeholder={"Custom UID"}
                                    value={uniqueIdField}
                                    disabled={creating || !isAdmin}
                                    onChange={(value) => setUniqueId(value)}
                                    className="xl:text-base text-xs w-full"
                                />
                            </div>
                        </div>

                        {/* Content */}
                        <div>
                          <MainStringInput multiline className="w-full"
                              placeholder={"Content"}
                              value={content}
                              disabled={creating}
                              onChange={(_value, e) => setContent(e.target.value)}
                              rows={12}
                              inputClassName="xl:text-base text-xs w-full in-primary"
                          />
                        </div>

                        {!user && (
                            <div className="flex items-center">
                                <MainStringInput
                                    placeholder={lang?.global?.api_key_input_placeholder || "API key"}
                                    value={apiKey}
                                    type="password"
                                    disabled={creating || isKeyValidating}
                                    onChange={(value) => {
                                        setIsKeyValid(null);
                                        setApiKey(value.toLowerCase());
                                    }}
                                    onFocus={() => setTimeout(() => setIsFocused(true), 100)}
                                    className={`lg:text-base text-xs w-full in-primary p-0 ${isFocused ? "text-dots" : ""} ${
                                        isKeyValid ? "border-lime-500 bg-lime-500 bg-opacity-10 text-dots" : ""
                                    } ${isKeyValid === false ? "border-red-400 bg-red-400 bg-opacity-5" : ""}`}
                                />
                                {isKeyValidating && <LoadingDot size="w-10" />}
                                {isKeyValid === true && !isKeyValidating && <FaCheck className="ml-2 w-6 h-6 text-lime-400" />}
                            </div>
                        )}

                        <NativeButton type="submit" disabled={creating} aria-busy={creating || undefined} className="w-full disabled:!opacity-100">
                            {creating ? "Creating..." : "Create"}
                        </NativeButton>
                    </div>
                </Surface>
            </form>
        </>
    );
}
