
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
    getAllMockFiles,
    deleteMockFile
} from "../mocks/mockFileStorage";

import { formatFileSize } from "../utils/fileValidation";

function getStatus(file, now) {
    if (
        file.expiresAt !== null &&
        now >= file.expiresAt
    ) {
        return "Expired";
    }

    if (
        file.maxDownloads !== null &&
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
    const [copiedCode, setCopiedCode] = useState("");
    const [error, setError] = useState("");
    const [now, setNow] = useState(() => Date.now());

    useEffect(() => {
        let active = true;

        async function loadFiles() {
            try {
                const records = await getAllMockFiles();

                if (active) {
                    setFiles(records);
                }
            } catch (err) {
                console.error(err);

                if (active) {
                    setError("Unable to load upload history.");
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
            `${window.location.origin}/f/${code}`;

        try {
            await navigator.clipboard.writeText(shareUrl);
            setCopiedCode(code);
            setError("");
        } catch {
            setError("Unable to copy the link.");
        }
    }

    async function handleDelete(code) {
        const confirmed = window.confirm(
            "Are you sure you want to delete this file?"
        );

        if (!confirmed) {
            return;
        }

        try {
            await deleteMockFile(code);

            setFiles((previous) =>
                previous.filter((file) => file.code !== code)
            );

            setError("");
        } catch (err) {
            console.error(err);
            setError("Unable to delete the file.");
        }
    }

    const activeFiles = files.filter(
        (file) => getStatus(file, now) === "Active"
    ).length;

    const totalDownloads = files.reduce(
        (total, file) => total + file.downloadCount,
        0
    );

    const filteredFiles = files.filter((file) =>
        file.fileName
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
                ) : filteredFiles.length === 0 ? (
                    <div className="history-empty">
                        <Files size={48} />

                        <h3>
                            {search
                                ? "No matching files"
                                : "No files uploaded yet"}
                        </h3>

                        <p>
                            {search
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
                                        {file.fileName}
                                    </strong>

                                    <span>
                                        {formatFileSize(file.fileSize)}
                                    </span>

                                    <span>
                                        Uploaded:{" "}
                                        {new Date(
                                            file.createdAt
                                        ).toLocaleString()}
                                    </span>

                                    <span>
                                        Downloads:{" "}
                                        {file.downloadCount}
                                        {" / "}
                                        {file.maxDownloads === null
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
                                        href={`/f/${file.code}`}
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
                                        onClick={() =>
                                            handleDelete(file.code)
                                        }
                                    >
                                        <Trash2 size={20} />
                                    </button>
                                </div>
                            </div>
                        );
                    })
                )}
            </div>

            <div className="upload-message">
                Demo mode: upload history is stored
                locally in this browser.
            </div>
        </section>
    );
}

export default HistoryPage;
