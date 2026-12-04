import type {Metadata} from "next";
import {notFound} from "next/navigation";
import {getUserApi} from "@/lib/apiGetters";
import type {UserObj} from "@/types/user";
import ProfileCardClient from "./ProfileCardClient";

export const metadata: Metadata = {
    title: "Space - User profile",
};

/** Stats card of a user. Hidden profiles are returned by the API only to their owner and admins. */
export default async function ProfileCardPage({params}: {params: Promise<{uid: string}>}) {
    const {uid} = await params;
    const response = await getUserApi(decodeURIComponent(uid));
    if (response.error || !response.data) notFound();
    return <ProfileCardClient user={response.data as UserObj}/>;
}
