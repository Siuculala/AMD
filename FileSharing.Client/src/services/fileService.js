
import api from "./api";
import { getOwnerToken } from "../utils/ownerToken";

export async function uploadFile(
    file,
    expiration,
    downloadLimit,
    onProgress,
    password = ""
) {
    const formData = new FormData();

    formData.append("file", file);

    if (password) {
        formData.append("password", password);
    }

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

function passwordHeaders(password) {
    if (!password) {
        return {};
    }

    const bytes = new TextEncoder().encode(password);

    const encoded = btoa(
        Array.from(
            bytes,
            byte => String.fromCharCode(byte)
        ).join("")
    );

    return {
        headers: {
            "X-File-Password": encoded
        }
    };
}

export async function previewFile(code, password = "") {
    const response = await api.get(
        `/files/${encodeURIComponent(code)}/preview`,
        {
            responseType: "blob",
            ...passwordHeaders(password)
        }
    );

    return response.data;
}

export async function downloadFile(code, password = "") {
    const response = await api.get(
        `/files/${encodeURIComponent(code)}/download`,
        {
            responseType: "blob",
            ...passwordHeaders(password)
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