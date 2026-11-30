import type { Metadata } from "next";
import S3Showcase from "./showcase";

export const metadata: Metadata = {
    title: "S3 monitoring / Design / Space",
    robots: { index: false, follow: false },
};

export default function S3DesignPage() {
    return <S3Showcase />;
}
