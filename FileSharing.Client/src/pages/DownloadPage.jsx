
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
    getMockFile,
    consumeMockDownload
} from "../mocks/mockFileStorage";

import { formatFileSize } from "../utils/fileValidation";

const IMAGE_TYPES = [
    "image/jpeg",
    "image/png",
    "image/gif",
    "image/webp"
];

function getFileStatus(record) {
    if (!record) {
        return "missing";
    }

    if (
        record.expiresAt !== null &&
        Date.now() >= record.expiresAt
    ) {
        return "expired";
    }

    if (
        record.maxDownloads !== null &&
        record.downloadCount >= record.maxDownloads
    ) {
        return "limit";
    }

    return "available";
}

function DownloadPage() {
    const { code } = useParams();

    const [result, setResult] = useState(null);
    const [isDownloading, setIsDownloading] = useState(false);
    const [error, setError] = useState("");

    useEffect(() => {
        let active = true;
        let objectUrl = "";

        async function loadFile() {
            try {
                const record = await getMockFile(code);

                if (!active) {
                    return;
                }

                const status = getFileStatus(record);

                if (status === "available") {
                    objectUrl = URL.createObjectURL(
                        record.file
                    );
                }

                setResult({
                    code,
                    record,
                    status,
                    objectUrl
                });
            } catch (err) {
                console.error("Cannot load file:", err);

                if (active) {
                    setResult({
                        code,
                        status: "error"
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

    async function handleDownload() {
        if (isDownloading) {
            return;
        }

        setIsDownloading(true);
        setError("");

        try {
            const response = await consumeMockDownload(code);

            if (response.status !== "available") {
                setResult((previous) => ({
                    ...previous,
                    status: response.status
                }));

                return;
            }

            const updatedRecord = response.record;

            const link = document.createElement("a");

            link.href = result.objectUrl;
            link.download = updatedRecord.fileName;

            document.body.appendChild(link);
            link.click();
            link.remove();

            setResult((previous) => ({
                ...previous,
                record: updatedRecord,
                status: getFileStatus(updatedRecord)
            }));
        } catch (err) {
            console.error("Download failed:", err);

            setError(
                "Unable to download the file. Please try again."
            );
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
            error: "Unable to load this file."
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

    const isImage = IMAGE_TYPES.includes(
        record.fileType
    );

    const remainingDownloads =
        record.maxDownloads === null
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
                        <strong>{record.fileName}</strong>

                        <span>
                            {formatFileSize(record.fileSize)}
                        </span>

                        <span>
                            {record.fileType ||
                                "Unknown file type"}
                        </span>
                    </div>

                    <span className="available-badge">
                        Available
                    </span>
                </div>

                <div className="file-preview">
                    {isImage ? (
                        <img
                            src={objectUrl}
                            alt={record.fileName}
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
                            {record.expiresAt === null
                                ? "Never"
                                : new Date(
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
                    disabled={isDownloading}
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

                <div className="upload-message">
                    Demo mode: file stored locally
                    in this browser.
                </div>
            </div>
        </>
    );
}

export default DownloadPage;
