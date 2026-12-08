// Server-only: encrypts and decrypts the auth_token cookie that the proxy reads.
// SECRET_KEY must never reach the browser, so nothing here may be exported as a Server Action
// or imported from client components.

async function getCryptoKey(): Promise<CryptoKey> {
    const key = process.env.SECRET_KEY;
    if (!key) {
        throw new Error("SECRET_KEY is not defined in environment variables.");
    }
    const keyData = new TextEncoder().encode(key);
    if (keyData.length !== 32) {
        throw new Error("SECRET_KEY must be a 32-character string.");
    }
    return await crypto.subtle.importKey(
        "raw",
        keyData,
        { name: "AES-CBC" },
        false,
        ["encrypt", "decrypt"]
    );
}

export async function encrypt(message: string): Promise<string> {
    const cryptoKey = await getCryptoKey();
    const data = new TextEncoder().encode(message);
    const iv = crypto.getRandomValues(new Uint8Array(16));

    const encrypted = await crypto.subtle.encrypt({ name: "AES-CBC", iv }, cryptoKey, data);

    // IV followed by the ciphertext, as base64
    const combined = new Uint8Array(iv.length + encrypted.byteLength);
    combined.set(iv);
    combined.set(new Uint8Array(encrypted), iv.length);
    return Buffer.from(combined).toString("base64");
}

/** Returns null for a cookie that is malformed or was encrypted with another key. */
export async function decrypt(encryptedMessage: string): Promise<string | null> {
    try {
        const cryptoKey = await getCryptoKey();
        const combined = Buffer.from(encryptedMessage, "base64");
        if (combined.length <= 16) return null;
        const iv = combined.subarray(0, 16);
        const encryptedData = combined.subarray(16);
        const decrypted = await crypto.subtle.decrypt({ name: "AES-CBC", iv }, cryptoKey, encryptedData);
        return new TextDecoder().decode(decrypted);
    } catch {
        return null;
    }
}
