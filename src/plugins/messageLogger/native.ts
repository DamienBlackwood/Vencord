/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { app, IpcMainInvokeEvent, shell } from "electron";
import { mkdir, readdir, rm, stat, writeFile } from "fs/promises";
import { basename, join } from "path";

const ATTACHMENT_DIR = join(app.getPath("userData"), "MessageLoggerAttachments");

/** Refuse anything that isn't a Discord CDN host, and cap what we'll write. */
const ALLOWED_HOSTS = new Set([
    "cdn.discordapp.com",
    "media.discordapp.net"
]);
const MAX_BYTES = 25 * 1024 * 1024;

/**
 * Filenames come from message content, so strip anything that could escape the
 * attachment directory or confuse the filesystem.
 */
function sanitizeFilename(name: string) {
    return basename(name)
        .replace(/[^a-zA-Z0-9._-]/g, "_")
        .slice(0, 200) || "attachment";
}

export async function saveAttachment(_: IpcMainInvokeEvent, url: string, filename: string) {
    try {
        let parsed: URL;
        try {
            parsed = new URL(url);
        } catch {
            return { ok: false, error: "Invalid URL" };
        }

        if (parsed.protocol !== "https:" || !ALLOWED_HOSTS.has(parsed.hostname))
            return { ok: false, error: `Refusing to download from ${parsed.hostname}` };

        const res = await fetch(url);
        if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };

        const length = Number(res.headers.get("content-length"));
        if (length > MAX_BYTES)
            return { ok: false, error: `Attachment too large (${length} bytes)` };

        const buffer = Buffer.from(await res.arrayBuffer());
        if (buffer.byteLength > MAX_BYTES)
            return { ok: false, error: `Attachment too large (${buffer.byteLength} bytes)` };

        await mkdir(ATTACHMENT_DIR, { recursive: true });

        const path = join(ATTACHMENT_DIR, sanitizeFilename(filename));
        await writeFile(path, buffer);

        return { ok: true, path };
    } catch (e) {
        return { ok: false, error: String(e) };
    }
}

export async function getAttachmentDirSize(_: IpcMainInvokeEvent) {
    try {
        const files = await readdir(ATTACHMENT_DIR);
        let bytes = 0;

        for (const file of files) {
            try {
                bytes += (await stat(join(ATTACHMENT_DIR, file))).size;
            } catch {
                // file vanished between listing and stat; skip it
            }
        }

        return { count: files.length, bytes };
    } catch {
        return { count: 0, bytes: 0 };
    }
}

export async function clearAttachments(_: IpcMainInvokeEvent) {
    try {
        await rm(ATTACHMENT_DIR, { recursive: true, force: true });
        return { ok: true };
    } catch (e) {
        return { ok: false, error: String(e) };
    }
}

export async function openAttachmentDir(_: IpcMainInvokeEvent) {
    await mkdir(ATTACHMENT_DIR, { recursive: true });
    shell.openPath(ATTACHMENT_DIR);
}
