import type {Metadata} from "next";
import {redirect} from "next/navigation";
import {getUserServer} from "@/app/_server/getUser";
import PublicProfileClient from "./PublicProfileClient";

export const metadata: Metadata = {title: "Space - Public profile"};

export default async function PublicProfileSettingsPage() {
    const user = await getUserServer();
    if (!user) redirect("/login?after=/home/profile/public");
    return <PublicProfileClient username={user.username}/>;
}
