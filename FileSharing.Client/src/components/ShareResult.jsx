
import { useState } from "react";

import {
    CheckCircle,
    Copy,
    Check,
    ExternalLink,
    FileText,
    Clock,
    Download,
    Upload
} from "lucide-react";

import { formatFileSize } from "../utils/fileValidation";

function ShareResult({
    file,
    shareUrl,
    expiration,
    downloadLimit,
    autoCopied = false,
    onReset
}) {
    const [copied, setCopied] = useState(autoCopied);
    const [copiedAutomatically, setCopiedAutomatically] =
        useState(autoCopied);
    const [copyError, setCopyError] = useState("");

    async function handleCopy() {
        try {
            await navigator.clipboard.writeText(shareUrl);

            setCopied(true);
            setCopiedAutomatically(false);
            setCopyError("");

        } catch {
            setCopied(false);
            setCopyError(
                "Unable to copy the link. Please copy it manually."
            );
        }
    }

    const expirationLabels = {
        "1": "1 hour",
        "24": "24 hours",
        "168": "7 days",
        "never": "Never"
    };

    const downloadLabel =
        downloadLimit === "unlimited"
            ? "Unlimited"
            : `${downloadLimit} ${downloadLimit === "1"
                ? "download"
                : "downloads"
            }`;

    return (
        <section className="share-result">
            <div className="success-icon">
                <CheckCircle size={42} />
            </div>

            <h2>Upload Successful!</h2>

            <p className="result-description">
                Your file is ready to share.
            </p>

            <div className="result-file">
                <FileText size={30} />

                <div className="result-file-info">
                    <strong>{file.name}</strong>

                    <span>
                        {formatFileSize(file.size)}
                    </span>
                </div>
            </div>

            <div className="share-link-group">
                <label htmlFor="shareLink">
                    Share Link
                </label>

                <div className="share-link-box">
                    <input
                        id="shareLink"
                        type="text"
                        value={shareUrl}
                        readOnly
                        onFocus={(event) =>
                            event.target.select()
                        }
                    />

                    <button
                        type="button"
                        onClick={handleCopy}
                        aria-label="Copy share link"
                    >
                        {copied
                            ? <Check size={20} />
                            : <Copy size={20} />
                        }
                    </button>
                </div>
            </div>

            <div className="result-settings">
                <div className="result-setting">
                    <span>
                        <Clock size={16} />
                        Expires in
                    </span>

                    <strong>
                        {expirationLabels[expiration]}
                    </strong>
                </div>

                <div className="result-setting">
                    <span>
                        <Download size={16} />
                        Download Limit
                    </span>

                    <strong>
                        {downloadLabel}
                    </strong>
                </div>
            </div>

            <button
                type="button"
                className={`copy-link-btn ${copied ? "copied-btn" : ""
                    }`}
                onClick={handleCopy}
            >
                {copied
                    ? <Check size={20} />
                    : <Copy size={20} />
                }

                {copied ? "Copied!" : "Copy Link"}
            </button>

            {copied && (
                <p className="copy-success" role="status">
                    {copiedAutomatically
                        ? "Share link automatically copied to clipboard."
                        : "Share link copied to clipboard."}
                </p>
            )}

            {copyError && (
                <div
                    className="file-error"
                    role="alert"
                >
                    {copyError}
                </div>
            )}

            <a
                href={shareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="open-link-btn"
            >
                <ExternalLink size={18} />
                Open Link
            </a>

            <button
                type="button"
                className="upload-another-btn"
                onClick={onReset}
            >
                <Upload size={18} />
                Upload Another File
            </button>
        </section>
    );
}

export default ShareResult;
