'use client';
import Surface from "@/components/ui/Surface";

import { NativeButton } from "@/components/ui/NativeButton";
import { SelectionInput } from "@/components/ui/SelectionInput";


import {useEffect, useRef, useState} from "react";
import {useRouter} from "next/navigation";
import {useTranslation} from "@/hooks/useTranslation";
import LoadingPage from "@/components/LoadingPage";
import {MdEmail} from "react-icons/md";
import {FaKey, FaUser} from "react-icons/fa";
import {toast} from "react-toastify";
import {FaArrowRight, FaCheck, FaLock} from "react-icons/fa6";
import {getApiUrl} from "@/lib/core";
import {useApiStatusStore} from "@/lib/stores/apiStatusStore";
import {ErrorPage} from "@/components/ErrorPage";
import {useAuthCheck} from "@/hooks/useAuthCheck";
import {AuthChecking} from "@/components/AuthChecking";
import {useUser} from "@/hooks/useUser";
import Link from "next/link";
import MainStringInput from "@/components/MainStringInput";
import {errorToast} from "@/lib/client";
import {isValidEmail, toAsciiAlnumEmail, toAsciiAlnumName, toAsciiAlnumPassword} from "@/lib/clientFuncs";

export default function RegisterPage() {

    const { isApiUp } = useApiStatusStore();

    const [username, setUsername] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [confirmPass, setConfirmPass] = useState("");
    const [inviteCode, setInviteCode] = useState("");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const submitLock = useRef(false);
    const { user, loadingUser } = useUser();
    const [agreed, setAgreed] = useState(false);

    const [isFocusedPass, setIsFocusedPass] = useState(false);
    const [isFocusedSecondPass, setIsFocusedSecondPass] = useState(false);

    const router = useRouter();

    const lang = useTranslation();

    const { checkingAuth, setCheckingAuth } = useAuthCheck({
        onValid: async () => {
            setCheckingAuth(true)
            router.push("/register/verify")
        },
    });

    useEffect(() => {
        if (user) {
            setLoading(true)
            router.push("/home/profile");
        }
    }, [user, loadingUser, router]);

    const handleSubmit = async (e: unknown) => {
        // @ts-expect-error
        e.preventDefault();

        if (password.length < 5) {
            return errorToast(lang.pages.login.short_password);
        }
        else if (!email.includes('@')) {
            return errorToast('Invalid email');
        }
        if (submitLock.current) return;
        submitLock.current = true;
        setSubmitting(true);

        const toastId = toast.info("Registering...", {
            isLoading: true
        })

        try {
            /*setPassword('');*/
            console.log("API URL: " + getApiUrl() + '/v1/auth/register');

            if (password !== confirmPass) {
                toast.update(toastId, { render: "Confirm password doesn't match your password!", type: "error", isLoading: false, autoClose: 3000, closeOnClick: true})
                return;
            }

            const response = await fetch(getApiUrl() + '/v1/auth/register', {
                method: 'POST',
                headers: {
                    "Access-Control-Allow-Origin": "*",
                    'Content-Type': 'application/json',
                    'Accept': 'application/json',
                },
                credentials: 'include',
                body: JSON.stringify({
                    username: username,
                    email: email,
                    password: password,
                    inviteCode: inviteCode
                }),
            });
            const data = await response.json();
            if (!response.ok) {
                if (!data["message"]) {
                    toast.update(toastId, { render: lang.pages.register.failed_alert, type: "error", isLoading: false, autoClose: 1500})
                    return;
                }
                toast.update(toastId, { render: data["message"], type: "error", isLoading: false, autoClose: 2000})
                return;
            }

            toast.update(toastId, { render: lang.pages.register.success_alert, type: "success", isLoading: false, autoClose: 3000, closeOnClick: true})
            setLoading(true);
            setTimeout(() => {
                router.push('register/verify?email=' + email);
            }, 500)
        } catch (e) {
            console.error(e);
            toast.update(toastId, { render: lang.pages.register.failed_alert, type: "error", isLoading: false, autoClose: 3000, closeOnClick: true})
        } finally {
            submitLock.current = false;
            setSubmitting(false);
        }
    };

    useEffect(() => {
        setLoading(false);
    }, []);

    if (loading || loadingUser || user) return <LoadingPage />

    if (checkingAuth) return <AuthChecking />

    if (!isApiUp && !loading) return <ErrorPage message={"Server error occurred"} lang={lang} callBack={() => {
            router.replace("/")
        }} />

    const confirmPassMatch: boolean = (typeof confirmPass != "undefined") && (confirmPass != password)

    const isMailValid: boolean = email == "" || isValidEmail(email)

    return (
        <>
            <main className="flex lg:mt-0 mt-20 overflow-y-hidden items-center justify-center sm:min-h-screen">

                <div className="max-w-lg w-full mx-3">
                    <Surface
                        className="box-primary shadow-xl overflow-hidden"
                    >
                        <div className="p-3 lg:p-8">
                            <h2 className="text-center text-3xl font-extrabold text-white">
                                {lang.pages.register.title}
                            </h2>
                            <p className="mt-4 text-center text-gray-400">{lang.pages.register.under_title}</p>
                            <form autoComplete={"off"} method="POST" onSubmit={handleSubmit} className="mt-8 space-y-6">
                                <div className="rounded-md shadow-sm">
                                    <div>
                                        <div className="flex items-center">
                                            < FaUser className="w-8 h-8 mr-2" />
                                            <MainStringInput
                                                placeholder={"username"}
                                                required
                                                value={username}
                                                onChange={(e) => setUsername(toAsciiAlnumName(e))}
                                                className={"w-full"}
                                            />
                                        </div>
                                    </div>
                                    <div className="mt-2">
                                        <div
                                            className={`text-red-500 text-xs italic mb-2 pl-8 transition-[max-height,opacity,transform] duration-500 ease-in-out ${
                                                !isMailValid
                                                    ? "max-h-32 opacity-100 translate-y-0"
                                                    : "max-h-0 opacity-0 -translate-y-2"
                                            }`}
                                        >
                                            Invalid email address
                                        </div>
                                        <div className="flex items-center">
                                            < MdEmail className="w-8 h-8 mr-2" />
                                            <MainStringInput
                                                type={"email"}
                                                autoComplete="off"
                                                placeholder={lang.pages.login.email_placeholder}
                                                required
                                                value={email}
                                                onChange={(e) => setEmail(toAsciiAlnumEmail(e))}
                                                className={`${(!isMailValid) ? "!border-red-600 hover:border-red-500 " : ""} w-full`}
                                            />
                                        </div>
                                    </div>
                                    <div className="mt-4">
                                        <div className="flex items-center">
                                            < FaLock className="w-8 h-8 mr-2" />
                                            <MainStringInput
                                                placeholder={lang.pages.login.password_placeholder}
                                                className={`w-full sm:text-sm text-xs ${isFocusedPass ? "text-dots" : ""}`}
                                                onFocus={() => {
                                                    setTimeout(() => setIsFocusedPass(true), 100);
                                                }}
                                                required
                                                autoComplete="off"
                                                value={password}
                                                onChange={(e) => setPassword(toAsciiAlnumPassword(e))}
                                            />
                                        </div>
                                    </div>
                                    <div className="mt-2 transition-all duration-500 ease-in-out">
                                        <div
                                            className={`text-red-500 text-xs italic mb-2 pl-8 transition-[max-height,opacity,transform] duration-500 ease-in-out ${
                                                confirmPassMatch
                                                    ? "max-h-32 opacity-100 translate-y-0"
                                                    : "max-h-0 opacity-0 -translate-y-2"
                                            }`}
                                        >
                                            Password doesn't match
                                        </div>
                                        <div className="flex items-center">
                                            < FaLock className="w-8 h-8 mr-2" />
                                            <MainStringInput
                                                placeholder={lang.pages.register.confirm_password_placeholder}
                                                className={`${(confirmPassMatch) ? "!border-red-600 hover:border-red-500 " : ""} w-full sm:text-sm text-xs ${isFocusedSecondPass ? "text-dots" : ""}`}
                                                onFocus={() => {
                                                    setTimeout(() => setIsFocusedSecondPass(true), 100);
                                                }}
                                                required
                                                autoComplete="off"
                                                value={confirmPass}
                                                onChange={(e) => setConfirmPass(toAsciiAlnumPassword(e))}
                                            />
                                        </div>
                                    </div>
                                    <div className="mt-4">
                                        <div className="flex items-center">
                                            < FaKey className="w-8 h-8 mr-2" />
                                            <MainStringInput
                                                placeholder={lang.pages.register.invite_code_placeholder}
                                                className={"w-full"}
                                                required
                                                value={inviteCode}
                                                onChange={(e) => setInviteCode(e)}
                                            />
                                        </div>
                                    </div>
                                </div>

                                {/* Agree to Terms + Privacy */}
                                <div className="mt-4">
                                    <label
                                        htmlFor="agree"
                                        className="flex items-center gap-3 cursor-pointer"
                                    >
                                        <SelectionInput
                                            id="agree"
                                            name="agree"
                                            type="checkbox"
                                            className="peer hidden"
                                            required
                                            checked={agreed}
                                            onChange={(e) => setAgreed(e.target.checked)}
                                        />

                                        {/* Custom Checkbox */}
                                        <div className="relative flex-shrink-0">
                                            <div
                                                className={`w-5 h-5 rounded border transition-all duration-200 ${
                                                    agreed
                                                        ? "bg-white border-white"
                                                        : "bg-gray-950/50 border-gray-600 hover:border-gray-500"
                                                }`}
                                            />
                                            <FaCheck
                                                className={`absolute inset-0 m-auto w-3 h-3 text-black transition-all duration-150 ${
                                                    agreed ? "opacity-100 scale-100" : "opacity-0 scale-0"
                                                }`}
                                            />
                                        </div>

                                        {/* Text */}
                                        <span className="text-xs sm:text-sm text-gray-300">
                                            I agree to the{" "}
                                            <Link
                                                href="/legal/terms"
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="text-white hover:text-gray-200 underline underline-offset-2 transition-colors"
                                            >
                                                Terms of Service
                                            </Link>
                                            {" "}and{" "}
                                            <Link
                                                href="/legal/privacy"
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="text-white hover:text-gray-200 underline underline-offset-2 transition-colors"
                                            >
                                                Privacy Policy
                                            </Link>
                                            .
                                        </span>
                                    </label>
                                </div>


                                <div className="flex items-center justify-center mt-4">

                                    <div className="text-sm font-bold flex">
                                        <span
                                            className="text-gray-400 mr-1">{lang.pages.register.already_have_account}</span>
                                        <p className="font-bold text-telegram hover:text-telegram-bright cursor-pointer"
                                           onClick={() => router.push('/login')}
                                        >{lang.pages.register.login_text}</p>

                                    </div>
                                </div>

                                <div>
                                    <NativeButton
                                        className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-lg bg-white text-black font-semibold text-sm transition-all duration-200 hover:bg-gray-100 hover:shadow-lg active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100"
                                        type="submit"
                                        disabled={!isValidEmail(email) || password.length < 5 || !confirmPass || !agreed || !inviteCode || submitting}
                                    >
                                        {lang.pages.register.button_text}
                                        <FaArrowRight size={14} />
                                    </NativeButton>
                                </div>
                            </form>
                        </div>
                    </Surface>
                </div>
            </main>
        </>
    )
}
