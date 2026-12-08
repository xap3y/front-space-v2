'use client';

import Link from "next/link";
import {FaHome} from "react-icons/fa";
import {FaRotateRight} from "react-icons/fa6";
import HoverDiv from "@/components/HoverDiv";

/** Shared fallback for `error.tsx` and `global-error.tsx`: what the visitor sees when a page crashes. */
export default function ErrorScreen({onRetry}: {onRetry: () => void}) {
    return (
        <div className="flex min-h-[100dvh] w-full flex-col items-center justify-center px-4 py-12 text-center">
            <div className="flex max-w-lg flex-col items-center gap-6">
                <div className="space-y-3">
                    <h1 className="text-2xl font-semibold text-white md:text-3xl">Something went wrong</h1>
                    <p className="text-sm leading-relaxed text-gray-400 md:text-base">
                        This page hit an unexpected error. Try loading it again – if it keeps happening, go back to the home page.
                    </p>
                </div>
                <div className="flex flex-col gap-3 pt-2 sm:flex-row">
                    <HoverDiv onClick={onRetry} icon={<FaRotateRight className="h-4 w-4"/>} bg="white" text="black"
                              className="px-6 py-2.5 text-sm font-medium">
                        Try again
                    </HoverDiv>
                    <Link href="/" className="inline-flex">
                        <HoverDiv icon={<FaHome className="h-4 w-4"/>} bg="rgb(0 0 0 / .5)" text="white"
                                  className="px-6 py-2.5 text-sm font-medium">
                            Home
                        </HoverDiv>
                    </Link>
                </div>
            </div>
        </div>
    );
}
