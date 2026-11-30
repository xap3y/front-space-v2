"use client";

import { useMemo, useState } from "react";
import { FaRotateRight, FaTriangleExclamation, FaXmark } from "react-icons/fa6";
import MainStringInput from "@/components/MainStringInput";
import { Badge, Button, SegmentedControl } from "@/components/ui";
import Surface from "@/components/ui/Surface";
import type { BucketInfo, BucketScan, HealthSnapshot, Integrity, MonthUsage, PrefixUsage, StoredObject } from "./types";

const PREFIX_COLORS = ["#38bdf8", "#a78bfa", "#fbbf24", "#34d399", "#f472b6", "#a1a1aa"];
const SLOW_MS = 500;

export function formatBytes(value: number) {
    if (value <= 0) return "0 B";
    const units = ["B", "KB", "MB", "GB", "TB"];
    let unit = 0;
    let amount = value;
    while (amount >= 1024 && unit < units.length - 1) {
        amount /= 1024;
        unit += 1;
    }
    return `${amount.toFixed(unit >= 3 || amount < 10 ? (unit ? 2 : 0) : 1)} ${units[unit]}`;
}

const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
const dateTimeFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
const timeFormat = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });
const monthFormat = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" });
const date = (value: string | null) => value ? dateFormat.format(new Date(value)) : "—";
const dateTime = (value: string) => dateTimeFormat.format(new Date(value));
const time = (value: string) => timeFormat.format(new Date(value));
const monthLabel = (value: string) => monthFormat.format(new Date(`${value}-01T00:00:00Z`));
const count = (value: number) => value.toLocaleString("en-US");
const percent = (value: number) => `${(value * 100).toFixed(value < 0.01 ? 2 : 1)}%`;
const prefixOf = (key: string) => key.includes("/") ? `${key.split("/")[0]}/` : "(root)";

type Props = {
    account?: string;
    buckets: BucketInfo[];
    bucket: string;
    onBucket: (name: string) => void;
    scan: BucketScan | null;
    health: HealthSnapshot | null;
    scanning: boolean;
    healthLoading?: boolean;
    requestError?: string;
    onRescan: () => void;
};

export default function StorageMonitor({ account, buckets, bucket, onBucket, scan, health, scanning, healthLoading = false, requestError, onRescan }: Props) {
    const [focusPrefix, setFocusPrefix] = useState<string | null>(null);
    const [hoverPrefix, setHoverPrefix] = useState<string | null>(null);
    const [search, setSearch] = useState("");
    const [onlyOrphans, setOnlyOrphans] = useState(false);

    const loading = scanning && !scan?.scannedAt;
    const activePrefix = hoverPrefix ?? focusPrefix;
    const bucketInfo = buckets.find((item) => item.name === bucket);
    const colors = useMemo(() => new Map((scan?.prefixes ?? []).map((prefix, index) => [prefix.name, PREFIX_COLORS[Math.min(index, PREFIX_COLORS.length - 1)]])), [scan]);

    const visibleObjects = (scan?.largest ?? []).filter((item) => {
        if (focusPrefix && prefixOf(item.key) !== focusPrefix) return false;
        if (onlyOrphans && item.link.kind !== "orphan") return false;
        const query = search.trim().toLowerCase();
        return !query || item.key.toLowerCase().includes(query) || item.link.label.toLowerCase().includes(query);
    });

    function switchBucket(value: string) {
        setFocusPrefix(null);
        setHoverPrefix(null);
        setOnlyOrphans(false);
        setSearch("");
        onBucket(value);
    }

    const toggleFocus = (name: string) => setFocusPrefix((current) => current === name ? null : name);
    const neverScanned = Boolean(scan?.error && !scan.scannedAt);

    return (
        <div className="space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="min-w-0">
                    <h1 className="text-xl">S3 storage</h1>
                    <p className="mt-1 text-xs text-zinc-500">
                        Cloudflare R2{account ? ` · ${account}` : ""} · {scanning ? "scanning…" : scan?.scannedAt ? `last scan ${dateTime(scan.scannedAt)}` : "not scanned yet"}
                        {!scanning && scan?.scannedAt && scan.durationMs > 0 && ` · took ${count(scan.durationMs)} ms`}
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    {buckets.length > 1 && (
                        <SegmentedControl label="Bucket" value={bucket} onChange={switchBucket}
                            options={buckets.map((item) => ({ value: item.name, label: item.name }))} />
                    )}
                    <Button size="small" icon={<FaRotateRight className={scanning ? "animate-spin" : undefined} />} disabled={scanning} onClick={onRescan}>
                        Rescan
                    </Button>
                </div>
            </div>

            {requestError && <p role="alert" className="text-xs text-red-400">{requestError}</p>}
            {scan?.error && scan.scannedAt && (
                <p role="alert" className="flex flex-wrap items-center gap-x-2 rounded border border-amber-900/70 bg-amber-950/20 px-3 py-2 text-xs text-amber-200">
                    <FaTriangleExclamation aria-hidden="true" />
                    The scan at {time(scan.error.time)} failed with <span className="font-mono">{scan.error.code}</span>.
                    <span className="text-amber-200/70">Showing results from {dateTime(scan.scannedAt)}.</span>
                </p>
            )}

            {neverScanned && scan?.error ? (
                <Unreachable error={scan.error} scanning={scanning} onRetry={onRescan} />
            ) : (
                <>
                    <Surface className="p-4" aria-busy={loading}>
                        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                            <h2 className="text-sm text-zinc-200">Where the space goes</h2>
                            {loading || !scan ? <span className="h-4 w-72 max-w-full animate-pulse rounded bg-zinc-800" /> : (
                                <p className="text-xs text-zinc-500">
                                    <span className="text-base tabular-nums text-white">{formatBytes(scan.bytes)}</span>
                                    <span className="ml-1.5">
                                        in {count(scan.objects)} objects{bucketInfo?.created ? ` · bucket since ${date(bucketInfo.created)}` : ""}
                                        {scan.truncated && " · scan stopped at the object limit"}
                                    </span>
                                </p>
                            )}
                        </div>
                        {!loading && scan && scan.objects === 0 ? (
                            <p className="mt-4 rounded border border-dashed border-zinc-800 p-4 text-xs text-zinc-400">
                                This bucket is empty. Uploads will show up here after the next scan.
                            </p>
                        ) : (
                            <>
                                <CompositionBar prefixes={scan?.prefixes ?? []} total={scan?.bytes ?? 0} colors={colors} loading={loading || !scan}
                                    active={activePrefix} onHover={setHoverPrefix} onSelect={toggleFocus} />
                                <PrefixTable prefixes={scan?.prefixes ?? []} total={scan?.bytes ?? 0} colors={colors} loading={loading || !scan}
                                    active={activePrefix} selected={focusPrefix} onHover={setHoverPrefix} onSelect={toggleFocus} />
                            </>
                        )}
                    </Surface>

                    <div className="grid gap-3 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
                        <Growth months={scan?.months ?? []} loading={loading || !scan} />
                        <IntegrityPanel integrity={scan?.integrity ?? null} loading={loading || !scan} onShowOrphans={() => {
                            setOnlyOrphans(true);
                            setFocusPrefix(null);
                            document.getElementById("largest-objects")?.scrollIntoView({ behavior: "smooth", block: "start" });
                        }} />
                    </div>

                    <Surface id="largest-objects" className="scroll-mt-4 overflow-hidden">
                        <div className="flex flex-wrap items-center gap-2 border-b border-zinc-800 p-2">
                            <h2 className="px-1 text-sm text-zinc-200">Largest objects</h2>
                            <span className="text-xs text-zinc-500">top {scan?.largest.length ?? 0}</span>
                            <MainStringInput className="w-full sm:ml-auto sm:w-72" placeholder="Search key or linked record" value={search} onChange={setSearch} />
                            {focusPrefix && <FilterChip label={`Prefix ${focusPrefix}`} onClear={() => setFocusPrefix(null)} />}
                            {onlyOrphans && <FilterChip label="Orphans only" onClear={() => setOnlyOrphans(false)} />}
                        </div>
                        <ObjectTable objects={visibleObjects} max={scan?.largest[0]?.bytes ?? 1} loading={loading || !scan} />
                    </Surface>
                </>
            )}

            <Health health={health} loading={healthLoading} />
        </div>
    );
}

function CompositionBar({ prefixes, total, colors, loading, active, onHover, onSelect }: {
    prefixes: PrefixUsage[];
    total: number;
    colors: Map<string, string>;
    loading: boolean;
    active: string | null;
    onHover: (name: string | null) => void;
    onSelect: (name: string) => void;
}) {
    if (loading) return <div className="mt-4 h-9 animate-pulse rounded bg-zinc-800" />;
    return (
        <div className="mt-4 flex h-9 w-full gap-px overflow-hidden rounded" onMouseLeave={() => onHover(null)}>
            {prefixes.map((prefix) => (
                <button
                    key={prefix.name}
                    type="button"
                    aria-label={`${prefix.name} ${formatBytes(prefix.bytes)}, filter largest objects`}
                    title={`${prefix.name} · ${formatBytes(prefix.bytes)}`}
                    onMouseEnter={() => onHover(prefix.name)}
                    onFocus={() => onHover(prefix.name)}
                    onBlur={() => onHover(null)}
                    onClick={() => onSelect(prefix.name)}
                    className="relative min-w-[3px] transition-opacity duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300"
                    style={{
                        flexGrow: total ? prefix.bytes / total : 1,
                        flexBasis: 0,
                        background: colors.get(prefix.name),
                        opacity: active && active !== prefix.name ? 0.25 : 0.85,
                    }}
                >
                    {total > 0 && prefix.bytes / total > 0.12 && (
                        <span className="absolute inset-0 flex items-center px-2 text-xs font-medium text-black/80">{prefix.name}</span>
                    )}
                </button>
            ))}
        </div>
    );
}

function PrefixTable({ prefixes, total, colors, loading, active, selected, onHover, onSelect }: {
    prefixes: PrefixUsage[];
    total: number;
    colors: Map<string, string>;
    loading: boolean;
    active: string | null;
    selected: string | null;
    onHover: (name: string | null) => void;
    onSelect: (name: string) => void;
}) {
    return (
        <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[560px] text-xs">
                <thead>
                    <tr className="text-left text-zinc-500">
                        <th className="py-2 pr-3 font-normal">Prefix</th>
                        <th className="py-2 pr-3 text-right font-normal">Objects</th>
                        <th className="py-2 pr-3 text-right font-normal">Size</th>
                        <th className="py-2 pr-3 text-right font-normal">Share</th>
                        <th className="py-2 text-right font-normal">Added in 30 days</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/70" onMouseLeave={() => onHover(null)}>
                    {loading ? Array.from({ length: 3 }, (_, index) => (
                        <tr key={index}><td colSpan={5} className="py-2"><span className="block h-4 animate-pulse rounded bg-zinc-900" /></td></tr>
                    )) : prefixes.map((prefix) => (
                        <tr key={prefix.name} onMouseEnter={() => onHover(prefix.name)}
                            className={`transition-colors duration-150 ${active === prefix.name ? "bg-white/[.04]" : ""}`}>
                            <td className="py-1.5 pr-3">
                                <button
                                    type="button"
                                    aria-pressed={selected === prefix.name}
                                    onClick={() => onSelect(prefix.name)}
                                    className="inline-flex items-center gap-2 rounded px-1 py-0.5 font-mono text-zinc-200 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300 aria-pressed:text-sky-200"
                                >
                                    <span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm" style={{ background: colors.get(prefix.name) }} />
                                    {prefix.name}
                                </button>
                            </td>
                            <td className="py-1.5 pr-3 text-right tabular-nums text-zinc-400">{count(prefix.objects)}</td>
                            <td className="py-1.5 pr-3 text-right tabular-nums text-zinc-200">{formatBytes(prefix.bytes)}</td>
                            <td className="py-1.5 pr-3 text-right tabular-nums text-zinc-400">{total ? percent(prefix.bytes / total) : "—"}</td>
                            <td className="py-1.5 text-right tabular-nums text-zinc-400">{prefix.added30d ? `+${formatBytes(prefix.added30d)}` : "—"}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

/** Fills months without uploads so the timeline has no gaps. */
function continuous(months: MonthUsage[]) {
    if (months.length === 0) return [];
    const byMonth = new Map(months.map((month) => [month.month, month]));
    const [firstYear, firstMonth] = months[0].month.split("-").map(Number);
    const now = new Date();
    const result: MonthUsage[] = [];
    for (let year = firstYear, month = firstMonth; year < now.getUTCFullYear() || (year === now.getUTCFullYear() && month <= now.getUTCMonth() + 1);) {
        const key = `${year}-${String(month).padStart(2, "0")}`;
        result.push(byMonth.get(key) ?? { month: key, objects: 0, bytes: 0 });
        month += 1;
        if (month > 12) {
            month = 1;
            year += 1;
        }
    }
    return result;
}

function Growth({ months: source, loading }: { months: MonthUsage[]; loading: boolean }) {
    const [range, setRange] = useState<"6" | "12" | "all">("12");
    const [hover, setHover] = useState<number | null>(null);
    const months = useMemo(() => {
        let running = 0;
        const withTotal = continuous(source).map((month) => {
            running += month.bytes;
            return { ...month, cumulative: running };
        });
        return range === "all" ? withTotal : withTotal.slice(-Number(range));
    }, [source, range]);
    const maxAdded = Math.max(...months.map((month) => month.bytes), 1);
    const maxTotal = Math.max(...months.map((month) => month.cumulative), 1);
    const shown = hover !== null && hover < months.length ? hover : months.length - 1;
    const current = months[shown];
    const line = months.map((month, index) => {
        const x = months.length === 1 ? 50 : (index + 0.5) / months.length * 100;
        const y = 100 - month.cumulative / maxTotal * 92;
        return `${x},${y}`;
    }).join(" ");

    return (
        <Surface className="flex min-w-0 flex-col p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm text-zinc-200">Growth</h2>
                <SegmentedControl label="Growth range" value={range} onChange={setRange}
                    options={[{ value: "6", label: "6 months" }, { value: "12", label: "12 months" }, { value: "all", label: "All" }]} />
            </div>
            {loading ? <div className="mt-4 h-48 animate-pulse rounded bg-zinc-900" /> : !current ? (
                <p className="mt-4 text-xs text-zinc-500">No objects yet, so there is no growth to show.</p>
            ) : (
                <>
                    <p className="mt-3 text-xs text-zinc-500" aria-live="polite">
                        <span className="text-zinc-200">{monthLabel(current.month)} {current.month.slice(0, 4)}</span>
                        {" · "}added <span className="tabular-nums text-zinc-200">{formatBytes(current.bytes)}</span> in {count(current.objects)} objects
                        {" · "}bucket total <span className="tabular-nums text-zinc-200">{formatBytes(current.cumulative)}</span>
                    </p>
                    <div className="relative mt-3 h-44" onMouseLeave={() => setHover(null)}>
                        <div className="absolute inset-0 flex items-end gap-1">
                            {months.map((month, index) => (
                                <button
                                    key={month.month}
                                    type="button"
                                    aria-label={`${month.month}: added ${formatBytes(month.bytes)}, total ${formatBytes(month.cumulative)}`}
                                    onMouseEnter={() => setHover(index)}
                                    onFocus={() => setHover(index)}
                                    className="group flex h-full min-w-0 flex-1 items-end rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300"
                                >
                                    <span
                                        className={`block w-full rounded-t-sm transition-colors duration-150 ${index === shown ? "bg-sky-400" : "bg-sky-400/35 group-hover:bg-sky-400/60"}`}
                                        style={{ height: month.bytes ? `${Math.max(month.bytes / maxAdded * 88, 1.5)}%` : "1px" }}
                                    />
                                </button>
                            ))}
                        </div>
                        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full overflow-visible">
                            <polyline points={line} fill="none" stroke="#e4e4e7" strokeWidth="1.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" strokeOpacity="0.7" />
                        </svg>
                    </div>
                    <div className="mt-1.5 flex gap-1 text-[10px] text-zinc-500">
                        {months.map((month, index) => (
                            <span key={month.month} className={`min-w-0 flex-1 truncate text-center ${index === shown ? "text-zinc-300" : ""}`}>
                                {months.length > 12 && index % 2 ? "" : monthLabel(month.month)}
                            </span>
                        ))}
                    </div>
                    <div className="mt-3 flex flex-wrap gap-4 text-[11px] text-zinc-500">
                        <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm bg-sky-400/60" />Added per month (by last modified)</span>
                        <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="h-0.5 w-4 bg-zinc-300/70" />Bucket total</span>
                    </div>
                </>
            )}
        </Surface>
    );
}

function IntegrityPanel({ integrity, loading, onShowOrphans }: { integrity: Integrity | null; loading: boolean; onShowOrphans: () => void }) {
    const issues = integrity?.issues ?? [];
    const problems = (integrity?.orphans ?? 0) + (integrity?.missing ?? 0);
    return (
        <Surface className="flex min-w-0 flex-col p-4">
            <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm text-zinc-200">S3 vs. database</h2>
                {!loading && integrity?.tracked && (problems ? <Badge tone="warning">{count(problems)} to review</Badge> : <Badge tone="success">Consistent</Badge>)}
            </div>
            {loading ? <div className="mt-4 h-48 animate-pulse rounded bg-zinc-900" /> : !integrity?.tracked ? (
                <div className="mt-4 rounded border border-dashed border-zinc-800 p-4 text-xs leading-relaxed text-zinc-400">
                    <p className="text-zinc-200">This bucket is not used by Space for uploads.</p>
                    <p className="mt-1">There are no image or file records to compare it with. Size and growth are still measured above.</p>
                </div>
            ) : (
                <>
                    <dl className="mt-3 grid grid-cols-3 gap-px overflow-hidden rounded border border-zinc-800 bg-zinc-800 text-xs">
                        <div className="bg-[#0a0a0a] p-2.5">
                            <dt className="text-zinc-500">Linked</dt>
                            <dd className="mt-0.5 tabular-nums text-zinc-200">{count(integrity.linked)}</dd>
                        </div>
                        <div className="bg-[#0a0a0a] p-2.5">
                            <dt className="text-zinc-500">Orphaned in S3</dt>
                            <dd className={`mt-0.5 tabular-nums ${integrity.orphans ? "text-amber-300" : "text-zinc-200"}`}>
                                {count(integrity.orphans)}{integrity.orphans ? ` · ${formatBytes(integrity.orphanBytes)}` : ""}
                            </dd>
                        </div>
                        <div className="bg-[#0a0a0a] p-2.5">
                            <dt className="text-zinc-500">Missing in S3</dt>
                            <dd className={`mt-0.5 tabular-nums ${integrity.missing ? "text-red-300" : "text-zinc-200"}`}>{count(integrity.missing)}</dd>
                        </div>
                    </dl>
                    {issues.length === 0 ? (
                        <p className="mt-3 text-xs text-zinc-500">Every object under media/ and files/ has a record, and every record has its object.</p>
                    ) : (
                        <ul className="mt-3 max-h-80 divide-y divide-zinc-800/70 overflow-y-auto text-xs">
                            {issues.map((issue) => (
                                <li key={`${issue.kind}-${issue.key}`} className="flex gap-2.5 py-2">
                                    <span className="pt-px">{issue.kind === "orphan" ? <Badge tone="warning">Orphan</Badge> : <Badge tone="danger">Missing</Badge>}</span>
                                    <div className="min-w-0 flex-1">
                                        <p className="flex items-baseline gap-2">
                                            <span className="truncate font-mono text-zinc-200" title={issue.key}>{issue.key}</span>
                                            {issue.bytes !== null && <span className="ml-auto shrink-0 tabular-nums text-zinc-400">{formatBytes(issue.bytes)}</span>}
                                        </p>
                                        <p className="mt-0.5 text-zinc-500">{issue.detail}{issue.modified ? ` · uploaded ${date(issue.modified)}` : ""}</p>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    )}
                    <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800 pt-3 text-xs text-zinc-500">
                        <span>
                            Read-only. Compares media/ and files/ only.
                            {integrity.pending > 0 && (integrity.pending === 1
                                ? " 1 upload from the last 15 minutes is skipped."
                                : ` ${count(integrity.pending)} uploads from the last 15 minutes are skipped.`)}
                            {integrity.truncated && " List shortened to 100 items."}
                        </span>
                        {integrity.orphans > 0 && <Button size="small" onClick={onShowOrphans}>Show orphans in list</Button>}
                    </div>
                </>
            )}
        </Surface>
    );
}

function FilterChip({ label, onClear }: { label: string; onClear: () => void }) {
    return (
        <button type="button" onClick={onClear} aria-label={`Remove filter ${label}`}
            className="inline-flex items-center gap-1.5 rounded border border-sky-400/30 bg-sky-400/10 px-2 py-1 text-xs text-sky-200 hover:border-sky-300/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300">
            {label}
            <FaXmark aria-hidden="true" className="h-3 w-3 text-sky-300/70" />
        </button>
    );
}

function ObjectTable({ objects, max, loading }: { objects: StoredObject[]; max: number; loading: boolean }) {
    if (!loading && objects.length === 0) {
        return <p className="p-6 text-center text-xs text-zinc-500">No objects match these filters. Clear a filter above to see the full list.</p>;
    }
    return (
        <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-xs">
                <thead>
                    <tr className="border-b border-zinc-800 text-left text-zinc-500">
                        <th className="px-3 py-2 font-normal">Key</th>
                        <th className="px-3 py-2 font-normal">Size</th>
                        <th className="px-3 py-2 font-normal">Type</th>
                        <th className="px-3 py-2 font-normal">Linked record</th>
                        <th className="px-3 py-2 text-right font-normal">Modified</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/70">
                    {loading ? Array.from({ length: 6 }, (_, index) => (
                        <tr key={index}><td colSpan={5} className="px-3 py-2.5"><span className="block h-4 animate-pulse rounded bg-zinc-900" /></td></tr>
                    )) : objects.map((item) => (
                        <tr key={item.key} className="hover:bg-white/[.03]">
                            <td className="max-w-[340px] truncate px-3 py-2 font-mono text-zinc-200" title={item.key}>{item.key}</td>
                            <td className="w-56 px-3 py-2">
                                <div className="flex items-center gap-2">
                                    <span className="w-16 shrink-0 text-right tabular-nums text-zinc-200">{formatBytes(item.bytes)}</span>
                                    <span aria-hidden="true" className="h-1.5 flex-1 overflow-hidden rounded-full bg-zinc-800">
                                        <span className="block h-full rounded-full bg-zinc-400" style={{ width: `${Math.max(item.bytes / max * 100, 1)}%` }} />
                                    </span>
                                </div>
                            </td>
                            <td className="px-3 py-2 text-zinc-400">{item.type ?? "—"}</td>
                            <td className={`px-3 py-2 ${item.link.kind === "untracked" ? "text-zinc-500" : "text-zinc-300"}`}>
                                {item.link.kind === "orphan" ? <Badge tone="warning">Orphan</Badge> : item.link.label}
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums text-zinc-500">{date(item.modified)}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

function Health({ health, loading }: { health: HealthSnapshot | null; loading: boolean }) {
    const ops = health?.operations ?? [];
    const requests = ops.reduce((sum, op) => sum + op.requests, 0);
    const errorCount = ops.reduce((sum, op) => sum + op.errors, 0);
    const errorRate = requests ? errorCount / requests : 0;
    const getP95 = ops.find((op) => op.operation === "GET")?.p95 ?? null;
    const degraded = errorRate > 0.02 || (getP95 ?? 0) > 2000;
    const hours = health?.hours ?? [];
    const p95 = hours.map((hour) => hour.p95);
    const maxP95 = Math.max(...p95.map((value) => value ?? 0), SLOW_MS);
    const maxErrors = Math.max(...hours.map((hour) => hour.errors), 1);
    const segments: string[][] = [];
    p95.forEach((value, index) => {
        if (value === null) {
            segments.push([]);
            return;
        }
        if (segments.length === 0) segments.push([]);
        segments[segments.length - 1].push(`${(index + 0.5) / p95.length * 100},${100 - value / maxP95 * 90}`);
    });
    const threshold = 100 - SLOW_MS / maxP95 * 90;
    const since = health ? new Date(health.collectingSince) : null;
    const partial = since !== null && hours.length > 0 && since > new Date(hours[0].hour);

    return (
        <Surface className="p-4" aria-busy={loading}>
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm text-zinc-200">Health · last 24 hours</h2>
                {!loading && requests > 0 && (degraded ? (
                    <span className="inline-flex items-center gap-1.5 text-xs text-amber-300">
                        <FaTriangleExclamation aria-hidden="true" />
                        Degraded · error rate {percent(errorRate)}{getP95 !== null && ` · GET p95 ${count(getP95)} ms`}
                    </span>
                ) : (
                    <span className="text-xs text-zinc-400">
                        <span className="text-emerald-300">Healthy</span> · error rate {percent(errorRate)}{getP95 !== null && ` · GET p95 ${count(getP95)} ms`}
                    </span>
                ))}
            </div>
            {loading || !health ? <div className="mt-4 h-56 animate-pulse rounded bg-zinc-900" /> : requests === 0 ? (
                <p className="mt-4 rounded border border-dashed border-zinc-800 p-4 text-xs leading-relaxed text-zinc-400">
                    The API has made no S3 requests since {dateTime(health.collectingSince)}.
                    Requests appear here as soon as images or files are read, uploaded or deleted.
                </p>
            ) : (
                <div className="mt-4 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                    <div className="min-w-0">
                        <p className="text-xs text-zinc-500">p95 latency, all operations · errors per hour</p>
                        <div className="relative mt-2 h-32 rounded border border-zinc-800">
                            <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 h-full w-full">
                                <line x1="0" x2="100" y1={threshold} y2={threshold} stroke="#f59e0b" strokeOpacity="0.45" strokeDasharray="2 2" vectorEffect="non-scaling-stroke" />
                                {segments.filter((segment) => segment.length > 0).map((segment, index) => segment.length === 1 ? (
                                    <circle key={index} cx={segment[0].split(",")[0]} cy={segment[0].split(",")[1]} r="1.2" fill={degraded ? "#fbbf24" : "#38bdf8"} />
                                ) : (
                                    <polyline key={index} points={segment.join(" ")} fill="none" stroke={degraded ? "#fbbf24" : "#38bdf8"} strokeWidth="1.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                                ))}
                            </svg>
                            <span className="absolute right-1.5 text-[10px] text-amber-300/70" style={{ top: `calc(${threshold}% - 14px)` }}>{SLOW_MS} ms</span>
                        </div>
                        <div className="mt-1 flex h-8 items-end gap-px" aria-hidden="true">
                            {hours.map((hour) => (
                                <span key={hour.hour} title={`${time(hour.hour)} · ${count(hour.requests)} requests, ${count(hour.errors)} errors`}
                                    className="flex-1 rounded-t-sm bg-red-400/60"
                                    style={{ height: hour.errors ? `${Math.max(hour.errors / maxErrors * 100, 8)}%` : "1px", opacity: hour.errors ? 1 : 0.3 }} />
                            ))}
                        </div>
                        <div className="mt-1 flex justify-between text-[10px] text-zinc-500">
                            <span>{hours[0] ? time(hours[0].hour) : ""}</span>
                            <span>now</span>
                        </div>
                        {partial && <p className="mt-2 text-[11px] text-zinc-500">Collected since the API started at {dateTime(health.collectingSince)}.</p>}
                        <p className="sr-only">Highest hourly p95 {count(Math.max(...p95.map((value) => value ?? 0)))} ms, {count(errorCount)} errors in total.</p>
                    </div>
                    <div className="min-w-0 overflow-x-auto">
                        <table className="w-full min-w-[420px] text-xs">
                            <thead>
                                <tr className="text-left text-zinc-500">
                                    <th className="pb-2 pr-3 font-normal">Operation</th>
                                    <th className="pb-2 pr-3 text-right font-normal">Requests</th>
                                    <th className="pb-2 pr-3 text-right font-normal">Errors</th>
                                    <th className="pb-2 pr-3 text-right font-normal">p50 / p95</th>
                                    <th className="pb-2 font-normal">Most common</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-zinc-800/70">
                                {ops.map((op) => {
                                    const rate = op.requests ? op.errors / op.requests : 0;
                                    return (
                                        <tr key={op.operation}>
                                            <td className="py-1.5 pr-3 font-mono text-zinc-200">{op.operation}</td>
                                            <td className="py-1.5 pr-3 text-right tabular-nums text-zinc-400">{count(op.requests)}</td>
                                            <td className={`py-1.5 pr-3 text-right tabular-nums ${rate > 0.02 ? "text-red-300" : op.errors ? "text-zinc-200" : "text-zinc-600"}`}>
                                                {op.errors ? `${count(op.errors)} · ${percent(rate)}` : "0"}
                                            </td>
                                            <td className={`py-1.5 pr-3 text-right tabular-nums ${(op.p95 ?? 0) > 2000 ? "text-amber-300" : "text-zinc-400"}`}>
                                                {op.p50 === null ? "—" : `${count(op.p50)} / ${count(op.p95 ?? 0)} ms`}
                                            </td>
                                            <td className="py-1.5 text-zinc-500">{op.topError ?? "—"}</td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                        <p className="mt-2 text-[11px] text-zinc-500">Presigned uploads and downloads go straight to R2 and are not counted.</p>
                    </div>
                </div>
            )}
            {!loading && health && health.failures.length > 0 && (
                <div className="mt-5 border-t border-zinc-800 pt-3">
                    <h3 className="text-xs text-zinc-400">Recent failures</h3>
                    <ul className="mt-1 max-h-96 divide-y divide-zinc-800/70 overflow-y-auto text-xs">
                        {health.failures.map((failure, index) => (
                            <li key={`${failure.time}-${index}`} className="grid grid-cols-[3rem_3.5rem_minmax(0,1fr)] gap-x-3 gap-y-0.5 py-2 sm:grid-cols-[3rem_3.5rem_7rem_minmax(0,1fr)]">
                                <time dateTime={failure.time} className="tabular-nums text-zinc-500">{time(failure.time)}</time>
                                <span className="font-mono text-zinc-300">{failure.operation}</span>
                                <span className="col-start-3 truncate text-red-300 sm:col-start-auto" title={failure.code}>{failure.code}</span>
                                <span className="col-span-3 min-w-0 sm:col-span-1">
                                    <span className="block truncate font-mono text-zinc-200" title={failure.key}>{failure.key || "—"}</span>
                                    <span className="block break-words text-zinc-500">{failure.message}</span>
                                </span>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </Surface>
    );
}

function Unreachable({ error, scanning, onRetry }: { error: { time: string; code: string; message: string }; scanning: boolean; onRetry: () => void }) {
    return (
        <Surface className="p-6 text-xs">
            <p className="flex items-center gap-2 text-sm text-red-300"><FaTriangleExclamation aria-hidden="true" />Cannot read this bucket</p>
            <p className="mt-2 max-w-xl leading-relaxed text-zinc-400">
                The scan at {time(error.time)} failed with <span className="font-mono text-zinc-200">{error.code}</span>.
                Check the S3 endpoint and access key of the API. Uploads and downloads use the same key, so they may be failing too.
            </p>
            {error.message && <p className="mt-2 max-w-xl break-words font-mono text-zinc-500">{error.message}</p>}
            <div className="mt-4 flex gap-2">
                <Button size="small" icon={<FaRotateRight />} disabled={scanning} onClick={onRetry}>Try again</Button>
            </div>
        </Surface>
    );
}
