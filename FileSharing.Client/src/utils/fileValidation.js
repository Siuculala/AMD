export const MAX_FILE_SIZE = 10 * 1024 * 1024;

export function validateFile(file) {
    if (!file) {
        return "Please select a file.";
    }

    if (file.size === 0) {
        return "The selected file is empty.";
    }

    if (file.size > MAX_FILE_SIZE) {
        return "File size must not exceed 10 MB.";
    }

    return null;
}

export function formatFileSize(bytes) {
    if (bytes === 0) return "0 Bytes";

    const units = ["Bytes", "KB", "MB", "GB"];
    const index = Math.min(
        Math.floor(Math.log(bytes) / Math.log(1024)),
        units.length - 1
    );

    return (
        (bytes / Math.pow(1024, index)).toFixed(2)
        + " " + units[index]
    );
}