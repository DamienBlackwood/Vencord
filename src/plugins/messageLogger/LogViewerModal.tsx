/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import ErrorBoundary from "@components/ErrorBoundary";
import { classNameFactory } from "@utils/css";
import { RenderModalProps } from "@vencord/discord-types";
import { Button, ChannelStore, Modal, openModal, Text, TextInput, useEffect, useMemo, useState } from "@webpack/common";

import { clearAllLogs, deleteLog, getAllLogs, LoggedMessage } from "./logStore";

const cl = classNameFactory("vc-ml-viewer-");

export function openLogViewerModal() {
    openModal(props => (
        <ErrorBoundary>
            <LogViewerModal modalProps={props} />
        </ErrorBoundary>
    ));
}

type Filter = "all" | "deleted" | "edited";

function channelLabel(log: LoggedMessage) {
    const channel = ChannelStore.getChannel(log.channelId);
    if (!channel) return `#${log.channelId}`;

    return channel.name ? `#${channel.name}` : "Direct Message";
}

function LogEntry({ log, onDelete }: { log: LoggedMessage; onDelete: () => void; }) {
    return (
        <div className={cl("entry")}>
            <div className={cl("entry-header")}>
                <span className={cl("author")}>{log.authorName}</span>
                <span className={cl("channel")}>{channelLabel(log)}</span>
                <span className={cl("kind", log.kind)}>{log.kind}</span>
                <span className={cl("time")}>{new Date(log.loggedAt).toLocaleString()}</span>
                <button className={cl("delete")} onClick={onDelete} aria-label="Delete this log entry">×</button>
            </div>

            {log.edits.length > 0 && (
                <div className={cl("edits")}>
                    {log.edits.map((edit, i) => (
                        <div key={i} className={cl("edit")}>{edit.content}</div>
                    ))}
                </div>
            )}

            <div className={cl("content")}>{log.content || <em>(no text content)</em>}</div>

            {log.attachments.length > 0 && (
                <div className={cl("attachments")}>
                    {log.attachments.map(a => (
                        <span key={a.id} className={cl("attachment")}>
                            📎 {a.filename}
                            {a.localPath ? <span className={cl("saved")}> (saved)</span> : null}
                        </span>
                    ))}
                </div>
            )}
        </div>
    );
}

export function LogViewerModal({ modalProps }: { modalProps: RenderModalProps; }) {
    const [logs, setLogs] = useState<LoggedMessage[] | null>(null);
    const [query, setQuery] = useState("");
    const [filter, setFilter] = useState<Filter>("all");

    async function refresh() {
        setLogs(await getAllLogs());
    }

    useEffect(() => { refresh(); }, []);

    const visible = useMemo(() => {
        if (!logs) return [];

        const needle = query.toLowerCase().trim();

        return logs.filter(log => {
            if (filter !== "all" && log.kind !== filter) return false;
            if (!needle) return true;

            return log.content.toLowerCase().includes(needle)
                || log.authorName.toLowerCase().includes(needle)
                || log.authorId.includes(needle)
                || log.channelId.includes(needle)
                || log.edits.some(e => e.content.toLowerCase().includes(needle));
        });
    }, [logs, query, filter]);

    return (
        <Modal {...modalProps} size="lg" title="Message Log">
            <div className={cl("toolbar")}>
                <TextInput
                    value={query}
                    onChange={setQuery}
                    placeholder="Search content, author, or channel ID…"
                    className={cl("search")}
                />

                <div className={cl("filters")}>
                    {(["all", "deleted", "edited"] as const).map(f => (
                        <Button
                            key={f}
                            size={Button.Sizes.SMALL}
                            color={filter === f ? Button.Colors.BRAND : Button.Colors.PRIMARY}
                            onClick={() => setFilter(f)}
                        >
                            {f}
                        </Button>
                    ))}
                </div>
            </div>

            <div className={cl("summary")}>
                <Text variant="text-sm/normal">
                    {logs === null
                        ? "Loading…"
                        : `${visible.length} of ${logs.length} entries`}
                </Text>

                <Button
                    size={Button.Sizes.SMALL}
                    color={Button.Colors.RED}
                    disabled={!logs?.length}
                    onClick={async () => {
                        await clearAllLogs();
                        refresh();
                    }}
                >
                    Clear All
                </Button>
            </div>

            <div className={cl("list")}>
                {logs !== null && visible.length === 0 && (
                    <Text variant="text-md/normal" className={cl("empty")}>
                        {logs.length === 0
                            ? "Nothing logged yet."
                            : "No entries match your search."}
                    </Text>
                )}

                {visible.map(log => (
                    <LogEntry
                        key={log.id}
                        log={log}
                        onDelete={async () => {
                            await deleteLog(log.id);
                            refresh();
                        }}
                    />
                ))}
            </div>
        </Modal>
    );
}
