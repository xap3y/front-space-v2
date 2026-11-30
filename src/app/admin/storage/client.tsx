"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useUser } from "@/hooks/useUser";
import { getApiUrl } from "@/lib/core";
import StorageMonitor from "@/components/admin/storage/StorageMonitor";
import type { BucketInfo, BucketScan, HealthSnapshot } from "@/components/admin/storage/types";

const HEALTH_REFRESH_MS = 60_000;

export default function StorageClient() {
    const { user } = useUser();
    const key = user?.apiKey;
    const [buckets, setBuckets] = useState<BucketInfo[]>([]);
    const [bucket, setBucket] = useState("");
    const [scans, setScans] = useState<Record<string, BucketScan>>({});
    const [health, setHealth] = useState<HealthSnapshot | null>(null);
    const [scanning, setScanning] = useState(false);
    const [error, setError] = useState("");
    const scanRequest = useRef(0);

    const request = useCallback(async <T,>(path: string, method = "GET", signal?: AbortSignal): Promise<T> => {
        const response = await fetch(getApiUrl() + "/v1/admin/storage" + path, {
            method,
            headers: key ? { "X-API-Key": key } : undefined,
            credentials: "include",
            cache: "no-store",
            signal,
        });
        const body = await response.json().catch(() => null);
        if (!response.ok || !body || body.error) {
            throw new Error(typeof body?.message === "string" ? body.message : `Storage monitoring is unavailable (HTTP ${response.status})`);
        }
        return body.message as T;
    }, [key]);

    useEffect(() => {
        if (!key) return;
        const controller = new AbortController();
        request<{ buckets: BucketInfo[]; defaultBucket: string }>("", "GET", controller.signal).then((value) => {
            setBuckets(value.buckets);
            setBucket((current) => current || value.defaultBucket || value.buckets[0]?.name || "");
        }).catch((reason) => {
            if (!controller.signal.aborted) setError(reason.message);
        });
        return () => controller.abort();
    }, [key, request]);

    const loadBucket = useCallback(async (name: string, force: boolean) => {
        const id = ++scanRequest.current;
        setScanning(true);
        try {
            const path = `/buckets/${encodeURIComponent(name)}${force ? "/scan" : ""}`;
            const scan = await request<BucketScan>(path, force ? "POST" : "GET");
            setScans((current) => ({ ...current, [name]: scan }));
            setError("");
        } catch (reason) {
            setError(reason instanceof Error ? reason.message : "Scan failed");
        } finally {
            if (id === scanRequest.current) setScanning(false);
        }
    }, [request]);

    useEffect(() => {
        if (bucket && !scans[bucket]) void loadBucket(bucket, false);
    }, [bucket, scans, loadBucket]);

    useEffect(() => {
        if (!key) return;
        let controller = new AbortController();
        const refresh = () => {
            if (document.hidden) return;
            controller.abort();
            controller = new AbortController();
            request<HealthSnapshot>("/health", "GET", controller.signal).then(setHealth).catch((reason) => {
                if (!controller.signal.aborted) setError(reason.message);
            });
        };
        refresh();
        const timer = setInterval(refresh, HEALTH_REFRESH_MS);
        document.addEventListener("visibilitychange", refresh);
        return () => {
            controller.abort();
            clearInterval(timer);
            document.removeEventListener("visibilitychange", refresh);
        };
    }, [key, request]);

    return (
        <StorageMonitor
            buckets={buckets}
            bucket={bucket}
            onBucket={setBucket}
            scan={scans[bucket] ?? null}
            health={health}
            healthLoading={!health && !error}
            scanning={scanning || (Boolean(bucket) && !scans[bucket])}
            requestError={error}
            onRescan={() => bucket && void loadBucket(bucket, true)}
        />
    );
}
