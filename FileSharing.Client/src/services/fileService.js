
import api from "./api";
import { getOwnerToken } from "../utils/ownerToken";

export async function uploadFile(
    file,
    expiration,
    downloadLimit,
    onProgress
) {
    const formData = new FormData();

    formData.append("file", file);

    if (expiration !== "never") {
        const expiresAt = new Date(
            Date.now() + Number(expiration) * 60 * 60 * 1000
        ).toISOString();

        formData.append("expiresAt", expiresAt);
    }

    if (downloadLimit !== "unlimited") {
        formData.append(
            "maxDownloads",
            downloadLimit
        );
    }

    const response = await api.post(
        "/files/upload",
        formData,
        {
            headers: {
                "X-Owner-Token": getOwnerToken()
            },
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
        `/files/${encodeURIComponent(code)}`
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
        `/files/${encodeURIComponent(code)}/download`,
        {
            responseType: "blob"
        }
    );

    return response.data;
}

export async function getUploadHistory() {
    const response = await api.get(
        "/files",
        {
            headers: {
                "X-Owner-Token": getOwnerToken()
            }
        }
    );

    return response.data;
}

export async function deleteFile(code) {
    const response = await api.delete(
        `/files/${encodeURIComponent(code)}`,
        {
            headers: {
                "X-Owner-Token": getOwnerToken()
            }
        }
    );

    return response.data;
}