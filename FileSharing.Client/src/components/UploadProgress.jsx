
function UploadProgress({
    progress = null,
    label = "Uploading file..."
}) {
    const hasProgress = Number.isFinite(progress);

    const percentage = hasProgress
        ? Math.min(100, Math.max(0, Math.round(progress)))
        : null;

    return (
        <div className="upload-progress">
            <div className="progress-header">
                <span>{label}</span>

                {hasProgress && (
                    <strong>{percentage}%</strong>
                )}
            </div>

            <progress
                className="progress-bar"
                max={100}
                value={hasProgress ? percentage : undefined}
                aria-label={label}
            />

            <p className="progress-description">
                {percentage === 100
                    ? "Processing your file..."
                    : "Please keep this page open."}
            </p>
        </div>
    );
}

export default UploadProgress;
