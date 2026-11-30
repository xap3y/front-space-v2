/** Shapes returned by /v1/admin/storage. Instants are ISO-8601 strings. */

export type BucketInfo = { name: string; created: string | null; tracked: boolean };

export type PrefixUsage = { name: string; objects: number; bytes: number; added30d: number };
export type MonthUsage = { month: string; objects: number; bytes: number };
export type RecordLinkKind = "image" | "pack" | "orphan" | "untracked";
export type StoredObject = {
    key: string;
    bytes: number;
    modified: string | null;
    type: string | null;
    link: { kind: RecordLinkKind; label: string };
};
export type IntegrityIssue = { kind: "orphan" | "missing"; key: string; bytes: number | null; modified: string | null; detail: string };
export type Integrity = {
    tracked: boolean;
    linked: number;
    orphans: number;
    orphanBytes: number;
    missing: number;
    pending: number;
    issues: IntegrityIssue[];
    truncated: boolean;
};
export type ScanError = { time: string; code: string; message: string };
export type BucketScan = {
    bucket: string;
    scannedAt: string | null;
    durationMs: number;
    objects: number;
    bytes: number;
    truncated: boolean;
    prefixes: PrefixUsage[];
    months: MonthUsage[];
    largest: StoredObject[];
    integrity: Integrity | null;
    error: ScanError | null;
};

export type OperationStats = { operation: string; requests: number; errors: number; p50: number | null; p95: number | null; topError: string | null };
export type HourStats = { hour: string; requests: number; errors: number; p95: number | null };
export type RequestFailure = { time: string; operation: string; key: string; code: string; message: string };
export type HealthSnapshot = {
    collectingSince: string;
    operations: OperationStats[];
    hours: HourStats[];
    failures: RequestFailure[];
};
