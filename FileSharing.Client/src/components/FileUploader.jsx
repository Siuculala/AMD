
import { useRef, useState } from "react";
import {
    CloudUpload,
    FileText,
    X,
    AlertCircle
} from "lucide-react";

import {
    validateFile,
    formatFileSize
} from "../utils/fileValidation";

function FileUploader({ file, onFileChange }) {
    const inputRef = useRef(null);
    const [isDragging, setIsDragging] = useState(false);
    const [error, setError] = useState("");

    function handleFiles(files) {
        if (!files || files.length === 0) {
            return;
        }

        if (files.length > 1) {
            setError("Please select only one file.");
            onFileChange(null);
            return;
        }

        const selectedFile = files[0];
        const validationError = validateFile(selectedFile);

        if (validationError) {
            setError(validationError);
            onFileChange(null);
            return;
        }

        setError("");
        onFileChange(selectedFile);
    }

    function handleDrop(event) {
        event.preventDefault();
        setIsDragging(false);

        handleFiles(event.dataTransfer.files);
    }

    function removeFile() {
        onFileChange(null);
        setError("");

        if (inputRef.current) {
            inputRef.current.value = "";
        }
    }

    return (
        <div className="file-uploader">
            <div
                className={`drop-zone ${isDragging ? "dragging" : ""
                    } ${error ? "drop-zone-error" : ""}`}
                onDragOver={(event) => {
                    event.preventDefault();
                    setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
            >
                <div className="upload-icon">
                    <CloudUpload size={40} />
                </div>

                <h2>Drag & drop your file here</h2>

                <p>or browse files from your device</p>

                <input
                    type="file"
                    ref={inputRef}
                    hidden
                    onChange={(event) => {
                        handleFiles(event.target.files);
                        event.target.value = "";
                    }}
                />

                <button
                    type="button"
                    className="choose-file-btn"
                    onClick={() => inputRef.current?.click()}
                >
                    Choose File
                </button>

                <span className="file-limit">
                    Maximum file size: 10 MB
                </span>
            </div>

            {error && (
                <div className="file-error" role="alert">
                    <AlertCircle size={20} />

                    <span>{error}</span>

                    <button
                        type="button"
                        className="dismiss-error-btn"
                        onClick={() => setError("")}
                        aria-label="Dismiss error"
                    >
                        <X size={18} />
                    </button>
                </div>
            )}

            {file && (
                <div className="selected-file">
                    <FileText size={30} />

                    <div className="selected-file-info">
                        <strong>{file.name}</strong>

                        <span>
                            {formatFileSize(file.size)}
                        </span>
                    </div>

                    <button
                        type="button"
                        className="remove-file-btn"
                        onClick={removeFile}
                        aria-label="Remove selected file"
                    >
                        <X size={20} />
                    </button>
                </div>
            )}
        </div>
    );
}

export default FileUploader;
