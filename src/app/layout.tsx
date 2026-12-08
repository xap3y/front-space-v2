import type { Metadata } from "next";
/*import { Geist, Geist_Mono } from "next/font/google";*/

import "./globals.css";
import { ToastContainer } from "react-toastify";
import 'react-toastify/dist/ReactToastify.css';
import { Analytics } from '@vercel/analytics/next';
import LanguageSwitcher from "@/components/LanguageSwitcher";
import {ClientRoot} from "@/components/ClientRoot";
import Head from "next/head";
import { SpeedInsights } from "@vercel/speed-insights/next"
import CookieConsent from "@/components/CookieConsent";
import { GoogleAnalytics } from '@next/third-parties/google'
import packageInfo from "../../package.json";

/*const geistSans = Geist({
    variable: "--font-geist-sans",
    subsets: ["latin"],
});

const geistMono = Geist_Mono({
    variable: "--font-geist-mono",
    subsets: ["latin"],
});*/

export const metadata: Metadata = {
    title: "Space Frontend v2",
    description: "XAP3Y's space",
    keywords: ["XAP3Y", "XAP3X", "ksapeks", "xapex", "xapey", "xap3j", "ксап3й", "ксапей"],
    openGraph: {
        title: "XAP3Y's space",
        description: "Frontend for XAP3Y's space API",
        type: "website",
        locale: "en_US",
        siteName: "XAP3Y's space",
        url: "https://space.xap3y.eu",
        images: [
            {
                url: "/og-image.png",
                width: 1734,
                height: 907,
                alt: "Space",
            },
        ],
    },
    twitter: {
        title: "XAP3Y's space",
        description: "Frontend for XAP3Y's space API",
        site: "XAP3Y's space",
        card: "summary_large_image",
        images: ["/og-image.png"],
    },
    creator: "XAP3Y",
    // Automatic page translation (Chrome on Android) rewrites text nodes that React still owns,
    // which crashes the page on the next update. The site has its own language switcher.
    other: {google: "notranslate"},
};

export default function RootLayout({
                                       children,
                                   }: Readonly<{
    children: React.ReactNode;
}>) {
    return (
        <html lang="en" translate="no" className="notranslate">
        <Head>
            <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1"/>
            <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png"/>
            <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png"/>
            <link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png"/>
            <link rel="manifest" href="/site.webmanifest"/>
        </Head>
        <body
            cz-shortcut-listen="true"
            className={`dark h-full w-full antialiased bg-primary1 bg-primaryDottedSize bg-primaryDotted text-whitesmoke !font-source-code`}
        >
        <ClientRoot frontendVersion={packageInfo.version}>
            {children}
        </ClientRoot>
        <SpeedInsights />
        <ToastContainer theme={"dark"} />
        {/*<CookieConsent />*/}
        </body>
        </html>
    );
}
