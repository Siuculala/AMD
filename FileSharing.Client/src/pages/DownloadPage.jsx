import "./password.css";

import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";

import {
    Download,
    Clock,
    FileText,
    Image,
    AlertCircle,
    LoaderCircle,
    CloudUpload
} from "lucide-react";

import {
    getFileMetadata,
    previewFile,
    downloadFile
} from "../services/fileService";

import { formatFileSize } from "../utils/fileValidation";
import { getApiErrorMessage } from "../utils/apiError";

const IMAGE_TYPES = [
    "image/jpeg",
    "image/png",
    "image/gif",
    "image/webp"
];

function parseServerDate(value) {
    if (typeof value === "string") {
        const hasTimezone = /(?:Z|[+-]\d{2}:\d{2})$/i.test(value);

        return new Date(
            hasTimezone ? value : `${value}Z`
        );
    }

    return new Date(value);
}

function getFileStatus(record) {
    if (!record) {
        return "missing";
    }

    if (
        record.expiresAt != null &&
        Date.now() >= parseServerDate(record.expiresAt).getTime()
    ) {
        return "expired";
    }

    if (
        record.maxDownloads != null &&
        record.downloadCount >= record.maxDownloads
    ) {
        return "limit";
    }

    return "available";
}

function isPreviewable(record) {
    return record.isImage &&
        IMAGE_TYPES.includes(record.mimeType);
}

function DownloadPage() {
    const { code } = useParams();

    return <DownloadContent key={code} code={code} />;
}

function DownloadContent({ code }) {
    const [result, setResult] = useState(null);
    const [password, setPassword] = useState("");
    const [previewRequest, setPreviewRequest] = useState(null);
    const [protectedPreview, setProtectedPreview] = useState(null);
    const [isDownloading, setIsDownloading] = useState(false);
    const [error, setError] = useState("");

    useEffect(() => {
        let active = true;
        let objectUrl = "";

        async function loadFile() {
            try {
                const record = await getFileMetadata(code);

                if (!active) {
                    return;
                }

                const status = getFileStatus(record);

                if (
                    status === "available" &&
                    !record.isPasswordProtected &&
                    isPreviewable(record)
                ) {
                    try {
                        const blob = await previewFile(code);

                        if (!active) {
                            return;
                        }

                        objectUrl = URL.createObjectURL(blob);
                    } catch {
                        // Preview failure must not prevent downloading.
                        objectUrl = "";
                    }
                }

                if (active) {
                    setResult({
                        code,
                        record,
                        status,
                        objectUrl
                    });
                }
            } catch (err) {
                if (active) {
                    setResult({
                        code,
                        status:
                            err?.response?.status === 404
                                ? "unavailable"
                                : err?.response?.status === 410
                                    ? "expired"
                                    : "error",
                        message: getApiErrorMessage(err)
                    });
                }
            }
        }

        loadFile();

        return () => {
            active = false;

            if (objectUrl) {
                URL.revokeObjectURL(objectUrl);
            }
        };
    }, [code]);

    useEffect(() => {
        if (!previewRequest) {
            return;
        }

        let active = true;
        let url = "";

        async function loadProtectedPreview() {
            try {
                const blob = await previewFile(
                    code,
                    previewRequest.password
                );

                if (active) {
                    url = URL.createObjectURL(blob);

                    setProtectedPreview({
                        request: previewRequest,
                        objectUrl: url
                    });
                }
            } catch (err) {
                if (active) {
                    const status = err?.response?.status;

                    setProtectedPreview({
                        request: previewRequest,
                        error: status === 403
                            ? "Incorrect password."
                            : status === 429
                                ? "Too many attempts. Try again later."
                                : getApiErrorMessage(err)
                    });
                }
            }
        }

        loadProtectedPreview();

        return () => {
            active = false;

            if (url) {
                URL.revokeObjectURL(url);
            }
        };
    }, [code, previewRequest]);

    async function handleDownload() {
        if (
            isDownloading ||
            result?.status !== "available"
        ) {
            return;
        }

        setIsDownloading(true);
        setError("");

        try {
            const blob = result.record.isPasswordProtected
                ? await downloadFile(code, password)
                : await downloadFile(code);

            const downloadUrl = URL.createObjectURL(blob);

            const link = document.createElement("a");

            link.href = downloadUrl;
            link.download = result.record.originalFileName;

            document.body.appendChild(link);

            try {
                link.click();
            } finally {
                link.remove();

                setTimeout(() => {
                    URL.revokeObjectURL(downloadUrl);
                }, 1000);
            }

            const updatedRecord = {
                ...result.record,
                downloadCount:
                    result.record.downloadCount + 1
            };

            const updatedStatus = getFileStatus(updatedRecord);

            setResult((previous) => ({
                ...previous,
                record: updatedRecord,
                status: updatedStatus
            }));

            if (updatedStatus === "available") {
                try {
                    const latestRecord =
                        await getFileMetadata(code);

                    setResult((previous) => ({
                        ...previous,
                        record: latestRecord,
                        status: getFileStatus(latestRecord)
                    }));
                } catch (refreshError) {
                    if (
                        refreshError?.response?.status === 404 ||
                        refreshError?.response?.status === 410
                    ) {
                        setResult((previous) => ({
                            ...previous,
                            status: "unavailable"
                        }));
                    }
                }
            }

        } catch (err) {
            const status = err?.response?.status;

            if (status === 404 || status === 410) {
                setResult((previous) => ({
                    ...previous,
                    status: "unavailable"
                }));
            } else {
                setError(
                    status === 403
                        ? "Incorrect password."
                        : status === 429
                            ? "Too many attempts. Try again later."
                            : getApiErrorMessage(err)
                );
            }
        } finally {
            setIsDownloading(false);
        }
    }

    if (!result || result.code !== code) {
        return (
            <div className="download-card loading-state">
                <LoaderCircle
                    size={40}
                    className="spinner"
                />

                <h2>Loading file...</h2>

                <p>Please wait a moment.</p>
            </div>
        );
    }

    if (result.status !== "available") {
        const messages = {
            missing: "This file does not exist.",
            expired: "This file has expired.",
            limit: "Download limit reached.",
            unavailable:
                "This file does not exist, has expired, or has reached its download limit.",
            error:
                result.message || "Unable to load this file."
        };

        return (
            <div className="download-card error-state">
                <AlertCircle size={52} />

                <h2>File Unavailable</h2>

                <p>{messages[result.status]}</p>

                <Link to="/" className="back-upload-btn">
                    <CloudUpload size={20} />
                    Upload a New File
                </Link>
            </div>
        );
    }

    const { record, objectUrl } = result;

    const currentPreview =
        previewRequest &&
        protectedPreview?.request === previewRequest
            ? protectedPreview
            : null;

    const previewLoading =
        Boolean(previewRequest && !currentPreview);

    const visibleObjectUrl = record.isPasswordProtected
        ? currentPreview?.objectUrl
        : objectUrl;

    const isImage = isPreviewable(record);

    const remainingDownloads =
        record.maxDownloads == null
            ? "Unlimited"
            : `${Math.max(
                0,
                record.maxDownloads -
                record.downloadCount
            )} / ${record.maxDownloads}`;

    return (
        <>
            <section className="hero">
                <p className="subtitle">
                    SHARED FILE
                </p>

                <h1>Download File</h1>

                <p className="description">
                    Your shared file is ready to download.
                </p>
            </section>

            <div className="download-card">
                <div className="download-file-info">
                    {isImage ? (
                        <Image size={36} />
                    ) : (
                        <FileText size={36} />
                    )}

                    <div className="download-file-details">
                        <strong>
                            {record.originalFileName}
                        </strong>

                        <span>
                            {formatFileSize(record.sizeBytes)}
                        </span>

                        <span>
                            {record.mimeType ||
                                "Unknown file type"}
                        </span>
                    </div>

                    <span className="available-badge">
                        Available
                    </span>
                </div>

                {record.isPasswordProtected && (
                    <div className="password-field">
                        <label htmlFor="download-password">
                            Password Protected File
                        </label>

                        <input
                            id="download-password"
                            type="password"
                            value={password}
                            autoComplete="current-password"
                            maxLength={128}
                            disabled={isDownloading}
                            placeholder="Enter the file password"
                            onChange={event => {
                                setPassword(event.target.value);
                                setPreviewRequest(null);
                                setProtectedPreview(null);
                                setError("");
                            }}
                        />

                        <small>
                            Enter the password provided by the file owner.
                        </small>

                        {isImage && (
                            <button
                                type="button"
                                className="download-action-btn"
                                disabled={!password || previewLoading}
                                onClick={() =>
                                    setPreviewRequest({ password })
                                }
                            >
                                {previewLoading
                                    ? "Checking password..."
                                    : "Unlock Preview"}
                            </button>
                        )}

                        {currentPreview?.error && (
                            <div className="file-error" role="alert">
                                {currentPreview.error}
                            </div>
                        )}
                    </div>
                )}

                <div className="file-preview">
                    {isImage && visibleObjectUrl ? (
                        <img
                            src={visibleObjectUrl}
                            alt={record.originalFileName}
                            className="preview-image"
                        />
                    ) : (
                        <div className="generic-preview">
                            <FileText size={76} />

                            <p>Preview not available</p>

                            <span>
                                Download the file to view it.
                            </span>
                        </div>
                    )}
                </div>

                <div className="download-settings">
                    <div className="download-setting">
                        <span>
                            <Clock size={17} />
                            Expiration
                        </span>

                        <strong>
                            {record.expiresAt == null
                                ? "Never"
                                : parseServerDate(
                                    record.expiresAt
                                ).toLocaleString()}
                        </strong>
                    </div>

                    <div className="download-setting">
                        <span>
                            <Download size={17} />
                            Downloads Remaining
                        </span>

                        <strong>
                            {remainingDownloads}
                        </strong>
                    </div>
                </div>

                <button
                    type="button"
                    className="download-action-btn"
                    onClick={handleDownload}
                    disabled={isDownloading || (record.isPasswordProtected && !password)}
                >
                    {isDownloading ? (
                        <>
                            <LoaderCircle
                                size={22}
                                className="spinner"
                            />

                            Downloading...
                        </>
                    ) : (
                        <>
                            <Download size={22} />
                            Download File
                        </>
                    )}
                </button>

                {error && (
                    <div className="file-error" role="alert">
                        {error}
                    </div>
                )}

                <Link to="/" className="back-upload-btn">
                    <CloudUpload size={18} />
                    Upload Your Own File
                </Link>
            </div>
        </>
    );
}

export default DownloadPage;
