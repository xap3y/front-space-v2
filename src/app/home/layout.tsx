'use client';
import {SidebarComp} from "@/components/Sidebar";
import {FaFileAlt, FaHome, FaImages, FaPaste, FaHistory} from "react-icons/fa";
import { IoIosSettings } from "react-icons/io";
import {FaChartLine, FaFile, FaFolderClosed, FaLink, FaWandMagicSparkles} from "react-icons/fa6";
import {useTranslation} from "@/hooks/useTranslation";
import {PageProvider} from "@/context/PageContext";
import {IoMailOutline} from "react-icons/io5";
import {PiLinkSimpleBold} from "react-icons/pi";
import { FiTool } from "react-icons/fi";
import {MdFolderZip, MdPhotoLibrary} from "react-icons/md";
import PasswordChangeGate from "@/components/PasswordChangeGate";

export default function HomeLayout({
                                        children,
                                    }: {
    children: React.ReactNode
}) {

    const lang = useTranslation();

    return (
            <>
                <PageProvider>
                    <PasswordChangeGate />
                    <main className="min-h-screen max-h-screen overflow-x-hidden">
                        <div className="xl:flex">
                            <SidebarComp sidebar={[
                                {title: lang.comp.sidebar.home, icon: <FaHome className={"w-[20px] h-[20px]"} />, href: "/dashboard", page: "home"},
                                {title: "Analytics", icon: <FaChartLine className={"w-[20px] h-[20px]"} />, href: "/analytics", page: "analytics"},
                                {title: "Editor · Beta", icon: <FaWandMagicSparkles className={"w-[20px] h-[20px]"} />, href: "/editor", page: "editor"},
                                {title: lang.comp.sidebar.images, icon: <FaImages className={"w-[20px] h-[20px]"} />, href: "/gallery", page: "gallery"},
                                {title: "Albums", icon: <MdPhotoLibrary className={"w-[20px] h-[20px]"} />, href: "/albums", page: "albums", permission: "CREATE_ALBUMS"},
                                {title: lang.comp.sidebar.pastes, icon: <FaPaste className={"w-[20px] h-[20px]"} />, href: "/pastes", page: "pastes"},
                                {title: lang.comp.sidebar.short_urls, icon: <FaLink className={"w-[20px] h-[20px]"} />, href: "/urls", page: "urls"},
                                {title: lang.comp.sidebar.settings, icon: <IoIosSettings className={"w-[20px] h-[20px]"} />, href: "/settings", page: "settings"},
                                {title: "Temp Mail", icon: <IoMailOutline className={"w-[20px] h-[20px]"} />, href: "/tempmail", page: "tempmail"},
                                {title: "Connections", icon: <PiLinkSimpleBold className={"w-[20px] h-[20px]"} />, href: "/connections", page: "connections"},
                                {title: "Sessions", icon: <FaHistory className={"w-[20px] h-[20px]"} />, href: "/sessions", page: "sessions"},
                                {title: "Tools", icon: <FiTool className={"w-[20px] h-[20px]"} />, href: "/tools", page: "tools"},
                                {title: "Files", icon: <MdFolderZip className={"w-[20px] h-[20px]"} />, href: "/files", page: "files"},
                            ]}
                                profileText={lang.comp.sidebar.profile}
                                logoutText={lang.comp.sidebar.logout}
                            />
                            <section className="flex-1 min-w-0 bg-primary1 bg-primaryDottedSize bg-primaryDotted">
                                {children}
                            </section>
                        </div>
                    </main>
                </PageProvider>
            </>
        )
}
