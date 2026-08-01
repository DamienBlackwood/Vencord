/*
 * Vencord, a modification for Discord's desktop app
 * Copyright (c) 2026 Vendicated and contributors
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <https://www.gnu.org/licenses/>.
*/

import { clear, createStore, del, delMany, entries, set } from "@api/DataStore";
import { Logger } from "@utils/Logger";

const logger = new Logger("MessageLogger");

const store = createStore("MessageLoggerData", "MessageLoggerStore");

export interface LoggedAttachment {
    id: string;
    filename: string;
    url: string;
    contentType?: string;
    /** Locally persisted copy, saved by the attachment backup setting */
    localPath?: string;
}

export interface LoggedEdit {
    timestamp: number;
    content: string;
}

export interface LoggedMessage {
    id: string;
    channelId: string;
    guildId?: string;
    authorId: string;
    authorName: string;
    authorAvatar?: string;
    content: string;
    /** When the message itself was sent */
    timestamp: number;
    /** When we recorded the delete/edit */
    loggedAt: number;
    kind: "deleted" | "edited";
    edits: LoggedEdit[];
    attachments: LoggedAttachment[];
}

/**
 * Writes are fire-and-forget from Flux handlers, which run synchronously and
 * must not be blocked on IO. Failures are logged rather than surfaced, since a
 * failed log write should never break message rendering.
 */
export function saveLog(message: LoggedMessage) {
    set(message.id, message, store).catch(e => logger.error("Failed to save log", e));
}

export async function getAllLogs(): Promise<LoggedMessage[]> {
    try {
        const all = await entries<string, LoggedMessage>(store);
        return all
            .map(([, value]) => value)
            .filter(Boolean)
            .sort((a, b) => b.loggedAt - a.loggedAt);
    } catch (e) {
        logger.error("Failed to read logs", e);
        return [];
    }
}

export async function deleteLog(id: string) {
    try {
        await del(id, store);
    } catch (e) {
        logger.error("Failed to delete log", e);
    }
}

export async function clearAllLogs() {
    try {
        await clear(store);
    } catch (e) {
        logger.error("Failed to clear logs", e);
    }
}

export async function clearChannelLogs(channelId: string) {
    try {
        const all = await entries<string, LoggedMessage>(store);
        const ids = all
            .filter(([, value]) => value?.channelId === channelId)
            .map(([key]) => key);

        if (ids.length) await delMany(ids, store);
        return ids.length;
    } catch (e) {
        logger.error("Failed to clear channel logs", e);
        return 0;
    }
}

/**
 * Drops the oldest entries once the log exceeds `limit`. Called after writes
 * rather than on a timer so the store can never grow unboundedly between
 * restarts.
 */
export async function pruneToLimit(limit: number) {
    if (limit <= 0) return 0;

    try {
        const all = await entries<string, LoggedMessage>(store);
        if (all.length <= limit) return 0;

        const excess = all
            .filter(([, value]) => value)
            .sort((a, b) => a[1].loggedAt - b[1].loggedAt)
            .slice(0, all.length - limit)
            .map(([key]) => key);

        if (excess.length) await delMany(excess, store);
        return excess.length;
    } catch (e) {
        logger.error("Failed to prune logs", e);
        return 0;
    }
}

export async function pruneOlderThan(days: number) {
    if (days <= 0) return 0;

    const cutoff = Date.now() - days * 86_400_000;

    try {
        const all = await entries<string, LoggedMessage>(store);
        const stale = all
            .filter(([, value]) => value && value.loggedAt < cutoff)
            .map(([key]) => key);

        if (stale.length) await delMany(stale, store);
        return stale.length;
    } catch (e) {
        logger.error("Failed to prune old logs", e);
        return 0;
    }
}

export async function getLogCount() {
    try {
        return (await entries(store)).length;
    } catch {
        return 0;
    }
}
