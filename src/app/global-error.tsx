'use client';

import {useEffect} from "react";
import "./globals.css";
import ErrorScreen from "@/components/ErrorScreen";

/** Replaces the root layout when it crashes, so it brings its own document, styles and no-translate flags. */
export default function GlobalError({error, retry}: {error: unknown; retry: () => void}) {
    useEffect(() => {
        console.error(error);
    }, [error]);

    return (
        <html lang="en" translate="no" className="notranslate">
            <body className="dark h-full w-full antialiased bg-primary1 bg-primaryDottedSize bg-primaryDotted text-whitesmoke !font-source-code">
                <title>Something went wrong</title>
                <ErrorScreen onRetry={retry}/>
            </body>
        </html>
    );
}
