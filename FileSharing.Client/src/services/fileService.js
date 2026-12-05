
import api from "./api";

export async function uploadFile(
    file,
    expiration,
    downloadLimit,
    onProgress
) {
    const formData = new FormData();

    formData.append("file", file);

    if (expiration !== "never") {
        formData.append(
            "expirationHours",
            expiration
        );
    }

    if (downloadLimit !== "unlimited") {
        formData.append(
            "maxDownloads",
            downloadLimit
        );
    }

    const response = await api.post(
        "/files",
        formData,
        {
            onUploadProgress: (event) => {
                if (event.total && onProgress) {
                    const progress = Math.round(
                        (event.loaded * 100) / event.total
                    );

                    onProgress(progress);
                }
            }
        }
    );

    return response.data;
}

export async function getFileMetadata(code) {
    const response = await api.get(
        `/files/${encodeURIComponent(code)}/metadata`
    );

    return response.data;
}

export async function previewFile(code) {
    const response = await api.get(
        `/files/${encodeURIComponent(code)}/preview`,
        {
            responseType: "blob"
        }
    );

    return response.data;
}

export async function downloadFile(code) {
    const response = await api.get(
        `/files/${encodeURIComponent(code)}`,
        {
            responseType: "blob"
        }
    );

    return response.data;
}

export async function getUploadHistory() {
    const response = await api.get("/files");

    return response.data;
}

export async function deleteFile(code) {
    const response = await api.delete(
        `/files/${encodeURIComponent(code)}`
    );

    return response.data;
}
