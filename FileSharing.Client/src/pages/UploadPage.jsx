
import { useState } from "react";
import { Upload, LoaderCircle } from "lucide-react";

import FileUploader from "../components/FileUploader";
import FileSettings from "../components/FileSettings";
import ShareResult from "../components/ShareResult";
import UploadProgress from "../components/UploadProgress";

import { saveMockFile } from "../mocks/mockFileStorage";

function UploadPage() {
    const [file, setFile] = useState(null);
    const [expiration, setExpiration] = useState("24");
    const [downloadLimit, setDownloadLimit] = useState("10");
    const [result, setResult] = useState(null);
    const [isUploading, setIsUploading] = useState(false);
    const [error, setError] = useState("");

    async function handleUpload(event) {
        event.preventDefault();

        if (!file || isUploading) {
            return;
        }

        setIsUploading(true);
        setError("");

        try {
            const record = await saveMockFile(
                file,
                expiration,
                downloadLimit
            );

            const shareUrl =
                `${window.location.origin}/f/${record.code}`;

            let autoCopied = false;

            try {
                await navigator.clipboard.writeText(shareUrl);
                autoCopied = true;
            } catch {
                autoCopied = false;
            }

            setResult({
                file,
                shareUrl,
                expiration,
                downloadLimit,
                autoCopied
            });

        } catch (err) {
            console.error("Upload failed:", err);

            setError(
                "Unable to upload the file. Please try again."
            );

        } finally {
            setIsUploading(false);
        }
    }

    function handleReset() {
        setFile(null);
        setExpiration("24");
        setDownloadLimit("10");
        setResult(null);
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
                        Demo mode: your file is stored locally
                        in this browser, not on the server.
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
                    </fieldset>

                    {isUploading && (
                        <UploadProgress
                            progress={null}
                            label="Saving file locally..."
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
