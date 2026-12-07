
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import {
    Files,
    CheckCircle,
    Download,
    Search,
    FileText,
    Copy,
    Check,
    ExternalLink,
    Trash2,
    CloudUpload,
    LoaderCircle
} from "lucide-react";

import {
    getUploadHistory,
    deleteFile
} from "../services/fileService";

import { formatFileSize } from "../utils/fileValidation";
import { getApiErrorMessage } from "../utils/apiError";

function parseServerDate(value) {
    if (typeof value === "string") {
        const hasTimezone =
            /(?:Z|[+-]\d{2}:\d{2})$/i.test(value);

        return new Date(
            hasTimezone ? value : `${value}Z`
        );
    }

    return new Date(value);
}

function getStatus(file, now) {
    if (
        file.expiresAt != null &&
        now >= parseServerDate(file.expiresAt).getTime()
    ) {
        return "Expired";
    }

    if (
        file.maxDownloads != null &&
        file.downloadCount >= file.maxDownloads
    ) {
        return "Limit reached";
    }

    return "Active";
}

function HistoryPage() {
    const [files, setFiles] = useState([]);
    const [search, setSearch] = useState("");
    const [loading, setLoading] = useState(true);
    const [loadFailed, setLoadFailed] = useState(false);
    const [copiedCode, setCopiedCode] = useState("");
    const [deletingCode, setDeletingCode] = useState("");
    const [error, setError] = useState("");
    const [now, setNow] = useState(() => Date.now());

    useEffect(() => {
        let active = true;

        async function loadFiles() {
            try {
                const records = await getUploadHistory();

                if (!Array.isArray(records)) {
                    throw new Error("Invalid history response");
                }

                if (active) {
                    const sortedRecords = [...records].sort(
                        (a, b) =>
                            parseServerDate(b.createdAt).getTime() -
                            parseServerDate(a.createdAt).getTime()
                    );

                    setFiles(sortedRecords);
                }
            } catch (err) {
                if (active) {
                    setLoadFailed(true);
                    setError(getApiErrorMessage(err));
                }
            } finally {
                if (active) {
                    setLoading(false);
                }
            }
        }

        loadFiles();

        const timer = setInterval(() => {
            setNow(Date.now());
        }, 1000);

        return () => {
            active = false;
            clearInterval(timer);
        };
    }, []);

    async function handleCopy(code) {
        const shareUrl =
            `${window.location.origin}/f/${encodeURIComponent(code)}`;

        try {
            await navigator.clipboard.writeText(shareUrl);
            setCopiedCode(code);
            setError("");
        } catch {
            setError("Unable to copy the link.");
        }
    }

    async function handleDelete(code) {
        if (deletingCode) {
            return;
        }

        const confirmed = window.confirm(
            "Are you sure you want to delete this file?"
        );

        if (!confirmed) {
            return;
        }

        setDeletingCode(code);
        setError("");

        try {
            await deleteFile(code);

            setFiles((previous) =>
                previous.filter(
                    (file) => file.code !== code
                )
            );

            setCopiedCode((previous) =>
                previous === code ? "" : previous
            );

        } catch (err) {
            setError(getApiErrorMessage(err));

        } finally {
            setDeletingCode("");
        }
    }

    const activeFiles = files.filter(
        (file) => getStatus(file, now) === "Active"
    ).length;

    const totalDownloads = files.reduce(
        (total, file) =>
            total + (file.downloadCount ?? 0),
        0
    );

    const filteredFiles = files.filter((file) =>
        file.originalFileName
            .toLowerCase()
            .includes(search.trim().toLowerCase())
    );

    return (
        <section className="history-page">
            <section className="hero">
                <p className="subtitle">
                    FILE MANAGEMENT
                </p>

                <h1>Upload History</h1>

                <p className="description">
                    Manage and track your shared files.
                </p>
            </section>

            <div className="history-stats">
                <div className="stat-card">
                    <Files size={28} />
                    <span>Total Files</span>
                    <strong>{files.length}</strong>
                </div>

                <div className="stat-card">
                    <CheckCircle
                        size={28}
                        className="active-stat-icon"
                    />

                    <span>Active Files</span>
                    <strong>{activeFiles}</strong>
                </div>

                <div className="stat-card">
                    <Download size={28} />
                    <span>Total Downloads</span>
                    <strong>{totalDownloads}</strong>
                </div>
            </div>

            <div className="history-toolbar">
                <div className="history-search">
                    <Search size={20} />

                    <input
                        type="search"
                        placeholder="Search files..."
                        aria-label="Search files"
                        value={search}
                        onChange={(event) =>
                            setSearch(event.target.value)
                        }
                    />
                </div>

                <Link
                    to="/"
                    className="new-upload-btn"
                >
                    <CloudUpload size={20} />
                    New Upload
                </Link>
            </div>

            {error && (
                <div className="file-error" role="alert">
                    {error}
                </div>
            )}

            <div className="history-list">
                {loading ? (
                    <div className="history-empty">
                        <LoaderCircle
                            size={36}
                            className="spinner"
                        />

                        <h3>Loading files...</h3>
                    </div>

                ) : loadFailed ? (
                    <div className="history-empty">
                        <Files size={48} />

                        <h3>Unable to load upload history</h3>

                        <p>
                            Please refresh the page to try again.
                        </p>
                    </div>

                ) : filteredFiles.length === 0 ? (
                    <div className="history-empty">
                        <Files size={48} />

                        <h3>
                            {search.trim()
                                ? "No matching files"
                                : "No files uploaded yet"}
                        </h3>

                        <p>
                            {search.trim()
                                ? "Try another search."
                                : "Upload a file to get started."}
                        </p>
                    </div>

                ) : (
                    filteredFiles.map((file) => {
                        const status = getStatus(file, now);

                        const statusClass =
                            status === "Active"
                                ? "status-active"
                                : status === "Expired"
                                    ? "status-expired"
                                    : "status-limit";

                        return (
                            <div
                                className="history-item"
                                key={file.code}
                            >
                                <div className="history-file-icon">
                                    <FileText size={28} />
                                </div>

                                <div className="history-file-info">
                                    <strong>
                                        {file.originalFileName}
                                    </strong>

                                    <span>
                                        {formatFileSize(file.sizeBytes)}
                                    </span>

                                    <span>
                                        Uploaded:{" "}
                                        {parseServerDate(
                                            file.createdAt
                                        ).toLocaleString()}
                                    </span>

                                    <span>
                                        Downloads:{" "}
                                        {file.downloadCount}
                                        {" / "}
                                        {file.maxDownloads == null
                                            ? "Unlimited"
                                            : file.maxDownloads}
                                    </span>

                                    <div>
                                        <span
                                            className={`history-status ${statusClass}`}
                                        >
                                            {status}
                                        </span>
                                    </div>
                                </div>

                                <div className="history-actions">
                                    <button
                                        type="button"
                                        className="history-action"
                                        title="Copy share link"
                                        aria-label="Copy share link"
                                        onClick={() =>
                                            handleCopy(file.code)
                                        }
                                    >
                                        {copiedCode === file.code
                                            ? <Check size={20} />
                                            : <Copy size={20} />}
                                    </button>

                                    <a
                                        href={`/f/${encodeURIComponent(file.code)}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="history-action"
                                        title="Open file"
                                        aria-label="Open file"
                                    >
                                        <ExternalLink size={20} />
                                    </a>

                                    <button
                                        type="button"
                                        className="history-action delete-action"
                                        title="Delete file"
                                        aria-label="Delete file"
                                        disabled={Boolean(deletingCode)}
                                        onClick={() =>
                                            handleDelete(file.code)
                                        }
                                    >
                                        {deletingCode === file.code
                                            ? (
                                                <LoaderCircle
                                                    size={20}
                                                    className="spinner"
                                                />
                                            )
                                            : <Trash2 size={20} />}
                                    </button>
                                </div>
                            </div>
                        );
                    })
                )}
            </div>
        </section>
    );
}

export default HistoryPage;