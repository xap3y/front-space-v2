import type {ReactNode} from "react";
import {
    FaDiscord, FaEnvelope, FaFacebook, FaFacebookMessenger, FaGithub, FaGitlab, FaInstagram, FaLinkedin,
    FaReddit, FaSnapchat, FaSoundcloud, FaSpotify, FaSteam, FaTelegram, FaThreads, FaTiktok, FaTwitch, FaVk,
    FaWhatsapp, FaXTwitter, FaYoutube,
} from "react-icons/fa6";
import {PiBrowserBold} from "react-icons/pi";
import type {UserSocials} from "@/types/user";

type SocialLink = {key: keyof UserSocials; label: string; icon: ReactNode; href: (value: string) => string | null};

const handle = (value: string) => encodeURIComponent(value.trim().replace(/^@/, ""));

/** Only http(s) links are rendered, so a stored value can never become a javascript: URL. */
const website = (value: string) => /^https?:\/\//i.test(value.trim()) ? value.trim() : `https://${value.trim()}`;

const LINKS: SocialLink[] = [
    {key: "website", label: "Website", icon: <PiBrowserBold/>, href: website},
    {key: "email", label: "Email", icon: <FaEnvelope/>, href: value => `mailto:${value.trim()}`},
    {key: "github", label: "GitHub", icon: <FaGithub/>, href: value => `https://github.com/${handle(value)}`},
    {key: "gitlab", label: "GitLab", icon: <FaGitlab/>, href: value => `https://gitlab.com/${handle(value)}`},
    {key: "twitter", label: "X", icon: <FaXTwitter/>, href: value => `https://x.com/${handle(value)}`},
    {key: "instagram", label: "Instagram", icon: <FaInstagram/>, href: value => `https://instagram.com/${handle(value)}`},
    {key: "threads", label: "Threads", icon: <FaThreads/>, href: value => `https://www.threads.net/@${handle(value)}`},
    {key: "facebook", label: "Facebook", icon: <FaFacebook/>, href: value => `https://facebook.com/${handle(value)}`},
    {key: "messenger", label: "Messenger", icon: <FaFacebookMessenger/>, href: value => `https://m.me/${handle(value)}`},
    {key: "linkedin", label: "LinkedIn", icon: <FaLinkedin/>, href: value => `https://www.linkedin.com/in/${handle(value)}`},
    {key: "reddit", label: "Reddit", icon: <FaReddit/>, href: value => `https://reddit.com/user/${handle(value)}`},
    {key: "discord", label: "Discord", icon: <FaDiscord/>, href: value => `https://discord.gg/${handle(value)}`},
    {key: "telegram", label: "Telegram", icon: <FaTelegram/>, href: value => `https://t.me/${handle(value)}`},
    {key: "whatsapp", label: "WhatsApp", icon: <FaWhatsapp/>, href: value => `https://wa.me/${value.replace(/[^\d]/g, "")}`},
    {key: "youtube", label: "YouTube", icon: <FaYoutube/>, href: value => `https://youtube.com/@${handle(value)}`},
    {key: "twitch", label: "Twitch", icon: <FaTwitch/>, href: value => `https://twitch.tv/${handle(value)}`},
    {key: "tiktok", label: "TikTok", icon: <FaTiktok/>, href: value => `https://www.tiktok.com/@${handle(value)}`},
    {key: "spotify", label: "Spotify", icon: <FaSpotify/>, href: value => `https://open.spotify.com/user/${handle(value)}`},
    {key: "soundcloud", label: "SoundCloud", icon: <FaSoundcloud/>, href: value => `https://soundcloud.com/${handle(value)}`},
    {key: "steam", label: "Steam", icon: <FaSteam/>, href: value => `https://steamcommunity.com/id/${handle(value)}`},
    {key: "snapchat", label: "Snapchat", icon: <FaSnapchat/>, href: value => `https://snapchat.com/add/${handle(value)}`},
    {key: "vk", label: "VK", icon: <FaVk/>, href: value => `https://vk.com/${handle(value)}`},
];

/** Compact row of the user's filled-in social profiles. Renders nothing when there are none. */
export default function ProfileSocialLinks({socials}: {socials?: UserSocials | null}) {
    const links = LINKS.flatMap(link => {
        const value = socials?.[link.key];
        const href = value && value.trim() ? link.href(value) : null;
        return href ? [{...link, href}] : [];
    });
    if (links.length === 0) return null;

    return (
        <ul className="flex flex-wrap gap-1.5" aria-label="Social profiles">
            {links.map(link => (
                <li key={link.key}>
                    <a href={link.href} target="_blank" rel="noopener noreferrer nofollow" title={link.label}
                       className="flex h-8 w-8 items-center justify-center rounded-md border border-zinc-800 bg-[#0a0a0a] text-sm text-zinc-400 transition-colors hover:border-zinc-600 hover:text-zinc-100 focus-visible:outline focus-visible:outline-1 focus-visible:outline-sky-400">
                        {link.icon}
                        <span className="sr-only">{link.label}</span>
                    </a>
                </li>
            ))}
        </ul>
    );
}
