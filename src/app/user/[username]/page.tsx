import {redirect} from "next/navigation";

/** Old address of the profile card; it now lives at `/profile/{uid}`. */
export default async function Page({params}: {params: Promise<{username: string}>}) {
    const {username} = await params;
    redirect(`/profile/${username}`);
}
