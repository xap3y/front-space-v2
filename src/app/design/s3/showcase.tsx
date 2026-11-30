"use client";

import { useState } from "react";
import Link from "next/link";
import StorageMonitor from "@/components/admin/storage/StorageMonitor";
import type { BucketInfo, BucketScan, HealthSnapshot, StoredObject } from "@/components/admin/storage/types";
import { SegmentedControl } from "@/components/ui";

/*
 * Design preview of /admin/storage with sample data in the API's shape.
 * Sizes, object counts, prefixes and monthly growth come from a read-only listing of the
 * R2 buckets on 28 Nov 2026. Object keys are replaced by synthetic IDs of the same shape.
 * Database links, integrity results and request health are synthetic.
 */

type PreviewState = "normal" | "degraded" | "loading" | "unreachable";

const MB = 1024 * 1024;
const mb = (value: number) => Math.round(value * MB);
const at = (day: string) => `${day}T12:00:00Z`;
const scannedAt = "2026-11-28T10:07:00Z";

const buckets: BucketInfo[] = [
    { name: "space", created: "2025-07-13T19:34:27Z", tracked: true },
    { name: "space-logs", created: "2025-10-01T17:23:27Z", tracked: false },
];

const object = (key: string, size: number, day: string, type: string | null, kind: StoredObject["link"]["kind"], label: string): StoredObject =>
    ({ key, bytes: mb(size), modified: at(day), type, link: { kind, label } });

const scans: Record<string, BucketScan> = {
    space: {
        bucket: "space",
        scannedAt,
        durationMs: 412,
        objects: 112,
        bytes: mb(2583.2),
        truncated: false,
        prefixes: [
            { name: "files/", objects: 49, bytes: mb(2023.9), added30d: mb(483.2) },
            { name: "media/", objects: 57, bytes: mb(388.5), added30d: mb(1.9) },
            { name: "(root)", objects: 2, bytes: mb(151.7), added30d: 0 },
            { name: "static/", objects: 2, bytes: mb(14.7), added30d: 0 },
            { name: "muni/", objects: 2, bytes: mb(4.4), added30d: mb(0.6) },
        ],
        months: [
            ["2025-07", 10, 153], ["2025-08", 7, 53], ["2025-09", 9, 16], ["2025-10", 6, 292], ["2025-11", 1, 0.2],
            ["2025-12", 1, 0.1], ["2026-01", 4, 1.2], ["2026-02", 2, 0.4], ["2026-03", 2, 15], ["2026-04", 10, 6],
            ["2026-07", 3, 0.3], ["2026-08", 21, 1465], ["2026-09", 25, 101], ["2026-10", 8, 477], ["2026-11", 3, 3],
        ].map(([month, objects, size]) => ({ month: month as string, objects: objects as number, bytes: mb(size as number) })),
        largest: [
            object("files/1788132045912.mp4", 370.0, "2026-08-30", "video/mp4", "pack", "File pack k3Vd9"),
            object("files/1791398120554.png", 369.5, "2026-10-07", "image/png", "pack", "File pack Qm81x"),
            object("files/1787651209877.mp4", 364.0, "2026-08-25", "video/mp4", "pack", "File pack Tz0aB"),
            object("files/1788046631208.mp4", 282.8, "2026-08-29", "video/mp4", "pack", "File pack k3Vd9"),
            object("files/1788047990315.mp4", 258.0, "2026-08-29", "video/mp4", "pack", "File pack k3Vd9"),
            object("media/NRTkq81ZpA", 228.9, "2025-10-03", "video/mp4", "image", "Image NRTkq81ZpA"),
            object("1877.png", 151.7, "2025-07-13", "image/png", "untracked", "Not tracked"),
            object("files/1791571033960.mp4", 106.7, "2026-10-10", "video/mp4", "pack", "File pack Qm81x"),
            object("files/1788139877421.mp4", 71.1, "2026-08-30", "video/mp4", "pack", "File pack k3Vd9"),
            object("media/C02YmTq7Lw", 62.8, "2025-10-26", "video/mp4", "image", "Image C02YmTq7Lw"),
            object("files/1789652402119.pdf", 56.6, "2026-09-13", "application/pdf", "pack", "File pack Lp4Ws"),
            object("media/6VI3xkD0Rb", 49.5, "2025-08-17", "image/png", "image", "Image 6VI3xkD0Rb"),
            object("files/1788140551207.rar", 43.9, "2026-08-30", "application/x-rar", "pack", "File pack k3Vd9"),
            object("files/1787395226740.jar", 42.9, "2026-08-22", "application/java-archive", "orphan", "No record"),
            object("static/cursor-pack.gif", 14.7, "2026-03-04", "image/gif", "untracked", "Not tracked"),
            object("media/03Dp7Hc2uX", 10.7, "2025-09-21", null, "orphan", "No record"),
            object("muni/2026-11-pdf-cache.pdf", 3.1, "2026-11-27", "application/pdf", "untracked", "Not tracked"),
        ],
        integrity: {
            tracked: true,
            linked: 104,
            orphans: 2,
            orphanBytes: mb(53.6),
            missing: 2,
            pending: 1,
            truncated: false,
            issues: [
                { kind: "orphan", key: "files/1787395226740.jar", bytes: mb(42.9), modified: at("2026-08-22"), detail: "No image or file record uses this key" },
                { kind: "orphan", key: "media/03Dp7Hc2uX", bytes: mb(10.7), modified: at("2025-09-21"), detail: "No image or file record uses this key" },
                { kind: "missing", key: "media/A7fQ2mZk1c.png", bytes: null, modified: null, detail: "Image A7fQ2mZk1c (user #14) points to a key that does not exist" },
                { kind: "missing", key: "files/1786210044518", bytes: null, modified: null, detail: "File pack Hh20e (user #3) points to a key that does not exist" },
            ],
        },
        error: null,
    },
    "space-logs": {
        bucket: "space-logs",
        scannedAt,
        durationMs: 188,
        objects: 105,
        bytes: mb(135.4),
        truncated: false,
        prefixes: [{ name: "single-tenant/", objects: 105, bytes: mb(135.4), added30d: mb(135.4) }],
        months: [{ month: "2026-11", objects: 105, bytes: mb(135.4) }],
        largest: [
            object("single-tenant/loki/chunks/7b1e0c4f/a91f", 4.8, "2026-11-28", null, "untracked", "Not tracked"),
            object("single-tenant/loki/chunks/7b1e0c4f/a3c0", 4.6, "2026-11-28", null, "untracked", "Not tracked"),
            object("single-tenant/loki/chunks/52d9fa10/0e11", 4.1, "2026-11-27", null, "untracked", "Not tracked"),
            object("single-tenant/loki/index/index_20419.gz", 0.04, "2026-11-28", "application/gzip", "untracked", "Not tracked"),
        ],
        integrity: { tracked: false, linked: 0, orphans: 0, orphanBytes: 0, missing: 0, pending: 0, issues: [], truncated: false },
        error: null,
    },
};

const hourStart = Date.UTC(2026, 10, 27, 11);
const p95ByHour = [170, 165, 160, 150, 148, 152, 160, 175, 190, 210, 230, 205, 190, 185, 200, 640, 380, 210, 195, 188, 182, 176, 172, 180];
const errorsByHour = [1, 0, 0, 0, 0, 1, 2, 1, 3, 4, 2, 3, 1, 2, 3, 9, 5, 2, 3, 2, 1, 2, 1, 0];

function healthFor(degraded: boolean): HealthSnapshot {
    const operations = [
        { operation: "GET", requests: 18420, errors: degraded ? 260 : 37, p50: 42, p95: degraded ? 2400 : 180, topError: degraded ? "Timeout ×201" : "NoSuchKey ×31" },
        { operation: "HEAD", requests: 2960, errors: 12, p50: 28, p95: 95, topError: "NoSuchKey ×12" },
        { operation: "PUT", requests: 214, errors: degraded ? 41 : 2, p50: 310, p95: degraded ? 6800 : 1420, topError: degraded ? "SlowDown ×38" : "SlowDown ×2" },
        { operation: "LIST", requests: 96, errors: 0, p50: 88, p95: 240, topError: null },
        { operation: "DELETE", requests: 38, errors: 0, p50: 51, p95: 130, topError: null },
    ];
    const hours = p95ByHour.map((p95, index) => ({
        hour: new Date(hourStart + index * 3600_000).toISOString(),
        requests: 900,
        errors: errorsByHour[index] + (degraded && index >= 19 ? 60 : 0),
        p95: degraded && index >= 19 ? p95 * 11 : p95,
    }));
    const failures = [
        { time: "2026-11-28T10:04:00Z", operation: "GET", key: "media/A7fQ2mZk1c.png", code: "NoSuchKey", message: "The specified key does not exist." },
        { time: "2026-11-28T09:51:00Z", operation: "PUT", key: "files/1795327009144", code: "SlowDown", message: "Reduce your request rate." },
        { time: "2026-11-28T09:47:00Z", operation: "HEAD", key: "files/1786210044518", code: "NoSuchKey", message: "The specified key does not exist." },
        { time: "2026-11-28T08:12:00Z", operation: "GET", key: "media/Zp0e1uQ7Vt.mp4", code: "Timeout", message: "Client execution did not complete before the specified timeout configuration: 10000 millis" },
    ];
    return {
        collectingSince: "2026-11-25T08:00:00Z",
        operations,
        hours,
        failures: degraded ? [
            { time: "2026-11-28T09:42:00Z", operation: "GET", key: "files/1788132045912", code: "Timeout", message: "Client execution did not complete before the specified timeout configuration: 10000 millis" },
            { time: "2026-11-28T09:40:00Z", operation: "PUT", key: "media/Wq02nB7cXe.mp4", code: "SlowDown", message: "Reduce your request rate." },
            ...failures,
        ] : failures,
    };
}

export default function S3Showcase() {
    const [state, setState] = useState<PreviewState>("normal");
    const [bucket, setBucket] = useState("space");
    const [rescanning, setRescanning] = useState(false);

    const scan: BucketScan | null = state === "loading" ? null : state === "unreachable" ? {
        bucket, scannedAt: null, durationMs: 0, objects: 0, bytes: 0, truncated: false, prefixes: [], months: [], largest: [], integrity: null,
        error: { time: "2026-11-28T10:07:00Z", code: "AccessDenied", message: "Access Denied (Service: S3, Status Code: 403)" },
    } : scans[bucket];

    function rescan() {
        setRescanning(true);
        setTimeout(() => setRescanning(false), 1200);
    }

    return (
        <div className="min-h-[100dvh] bg-black text-white">
            <div className="border-b border-sky-400/20 bg-sky-400/[.04]">
                <div className="mx-auto flex w-full max-w-[1400px] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2 text-xs xl:px-6">
                    <Link href="/design" className="text-zinc-400 hover:text-white">← Design</Link>
                    <p className="min-w-0 flex-1 basis-80 text-zinc-400">
                        Náhled stránky <Link href="/admin/storage" className="text-sky-200 underline underline-offset-2">/admin/storage</Link>.
                        Velikosti, počty, prefixy a růst jsou skutečné z R2 (28. 11. 2026), klíče jsou nahrazené. Vazby na DB, integrita a zdraví jsou smyšlené.
                    </p>
                    <SegmentedControl
                        label="Stav náhledu"
                        value={state}
                        onChange={setState}
                        options={[
                            { value: "normal", label: "Normální" },
                            { value: "degraded", label: "Zhoršené" },
                            { value: "loading", label: "Načítání" },
                            { value: "unreachable", label: "Nedostupné" },
                        ]}
                    />
                </div>
            </div>
            <main className="mx-auto w-full max-w-[1400px] p-4 xl:p-6">
                <StorageMonitor
                    account="account 0ea9…4fced"
                    buckets={buckets}
                    bucket={bucket}
                    onBucket={setBucket}
                    scan={scan}
                    health={state === "loading" ? null : healthFor(state === "degraded")}
                    scanning={state === "loading" || rescanning}
                    healthLoading={state === "loading"}
                    onRescan={state === "unreachable" ? () => setState("normal") : rescan}
                />
            </main>
        </div>
    );
}
