import "./password.css";

import { useState } from "react";
import { Upload, LoaderCircle } from "lucide-react";

import FileUploader from "../components/FileUploader";
import FileSettings from "../components/FileSettings";
import ShareResult from "../components/ShareResult";
import UploadProgress from "../components/UploadProgress";

import { uploadFile } from "../services/fileService";
import { getApiErrorMessage } from "../utils/apiError";

function UploadPage() {
    const [file, setFile] = useState(null);
    const [password, setPassword] = useState("");
    const [expiration, setExpiration] = useState("24");
    const [downloadLimit, setDownloadLimit] = useState("10");
    const [result, setResult] = useState(null);
    const [isUploading, setIsUploading] = useState(false);
    const [progress, setProgress] = useState(null);
    const [error, setError] = useState("");

    async function handleUpload(event) {
        event.preventDefault();

        if (!file || isUploading) {
            return;
        }

        if (password && (
            !password.trim() ||
            password.length < 8 ||
            password.length > 128
        )) {
            setError("Password must contain between 8 and 128 characters.");
            return;
        }

        setIsUploading(true);
        setProgress(null);
        setError("");

        try {
            const record = await uploadFile(
                file,
                expiration,
                downloadLimit,
                setProgress,
                ...(password ? [password] : [])
            );

            if (!record?.code) {
                setError(
                    "The server did not return a valid share code."
                );
                return;
            }

            const shareUrl =
                `${window.location.origin}/f/${encodeURIComponent(record.code)}`;

            let autoCopied = false;

            try {
                await navigator.clipboard.writeText(shareUrl);
                autoCopied = true;
            } catch {
                autoCopied = false;
            }

            setPassword("");
            setResult({
                file,
                shareUrl,
                expiration,
                downloadLimit,
                autoCopied
            });

        } catch (err) {
            setError(getApiErrorMessage(err));

        } finally {
            setIsUploading(false);
            setProgress(null);
        }
    }

    function handleReset() {
        setFile(null);
        setPassword("");
        setExpiration("24");
        setDownloadLimit("10");
        setResult(null);
        setProgress(null);
        setError("");
    }

    return (
        <>
            <section className="hero">
                <p className="subtitle">
                    SIMPLE FILE SHARING
                </p>

                <h1>Share files instantly.</h1>

                <p className="description">
                    Upload, share and download files with ease.
                </p>
            </section>

            {result ? (
                <div className="upload-card">
                    <div className="upload-message" role="status">
                        Your file has been uploaded to the server
                        and is ready to share.
                    </div>

                    <ShareResult
                        file={result.file}
                        shareUrl={result.shareUrl}
                        expiration={result.expiration}
                        downloadLimit={result.downloadLimit}
                        autoCopied={result.autoCopied}
                        onReset={handleReset}
                    />
                </div>
            ) : (
                <form
                    className="upload-card"
                    onSubmit={handleUpload}
                    aria-busy={isUploading}
                >
                    <fieldset
                        className="upload-fields"
                        disabled={isUploading}
                    >
                        <FileUploader
                            file={file}
                            onFileChange={(selectedFile) => {
                                if (!isUploading) {
                                    setFile(selectedFile);
                                    setError("");
                                }
                            }}
                        />

                        <FileSettings
                            expiration={expiration}
                            setExpiration={setExpiration}
                            downloadLimit={downloadLimit}
                            setDownloadLimit={setDownloadLimit}
                        />
                        <div className="password-field">
                            <label htmlFor="upload-password">
                                Password Protection (Optional)
                            </label>

                            <input
                                id="upload-password"
                                type="password"
                                value={password}
                                onChange={event =>
                                    setPassword(event.target.value)
                                }
                                minLength={8}
                                maxLength={128}
                                autoComplete="new-password"
                                placeholder="Enter a password"
                            />

                            <small>
                                Leave empty for public access.
                                Passwords must contain 8-128 characters.
                            </small>
                        </div>
                    </fieldset>

                    {isUploading && (
                        <UploadProgress
                            progress={progress}
                            label={
                                progress === 100
                                    ? "Processing file on server..."
                                    : "Uploading file..."
                            }
                        />
                    )}

                    <button
                        type="submit"
                        className="upload-submit-btn"
                        disabled={!file || isUploading}
                    >
                        {isUploading ? (
                            <>
                                <LoaderCircle
                                    size={20}
                                    className="spinner"
                                />
                                Processing...
                            </>
                        ) : (
                            <>
                                <Upload size={20} />
                                Upload & Generate Link
                            </>
                        )}
                    </button>

                    {error && (
                        <div
                            className="file-error"
                            role="alert"
                        >
                            {error}
                        </div>
                    )}
                </form>
            )}
        </>
    );
}

export default UploadPage;
