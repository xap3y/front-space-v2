// Bucket folder this environment keeps its objects in; must match the backend's S3_KEY_PREFIX.
const folder = (process.env.S3_KEY_PREFIX ?? "").trim().replace(/^\/+|\/+$/g, "");

/** Full bucket key for an application key such as `media/abc.png`. */
export function storageKey(key: string) {
    return folder ? `${folder}/${key}` : key;
}
