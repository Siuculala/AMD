
// @vitest-environment node

import {
    describe,
    it,
    expect,
    vi,
    beforeEach,
    afterEach
} from "vitest";

import { File } from "node:buffer";

import api from "./api";

import {
    uploadFile,
    getFileMetadata,
    previewFile,
    downloadFile,
    getUploadHistory,
    deleteFile
} from "./fileService";

vi.mock("./api", () => ({
    default: {
        post: vi.fn(),
        get: vi.fn(),
        delete: vi.fn()
    }
}));

vi.mock("../utils/ownerToken", () => ({
    getOwnerToken: () => "test-owner-token"
}));

const ownerHeaders = {
    headers: {
        "X-Owner-Token": "test-owner-token"
    }
};

beforeEach(() => {
    vi.resetAllMocks();

    vi.spyOn(Date, "now").mockReturnValue(
        Date.parse("2026-12-06T12:00:00Z")
    );
});

afterEach(() => {
    vi.restoreAllMocks();
});

function createTestFile() {
    return new File(
        ["Hello FileShare"],
        "example.txt",
        { type: "text/plain" }
    );
}

describe("File API Service", () => {

    it("should upload a file with correct settings and owner token", async () => {
        const file = createTestFile();

        const response = {
            code: "test123",
            originalFileName: "example.txt",
            sizeBytes: file.size,
            mimeType: "text/plain"
        };

        api.post.mockResolvedValue({
            data: response
        });

        const result = await uploadFile(
            file,
            "24",
            "10"
        );

        expect(api.post)
            .toHaveBeenCalledTimes(1);

        const [url, formData, config] =
            api.post.mock.calls[0];

        expect(url).toBe("/files/upload");

        expect(formData)
            .toBeInstanceOf(FormData);

        expect(formData.get("file").name)
            .toBe("example.txt");

        expect(formData.get("file").size)
            .toBe(file.size);

        expect(formData.get("expiresAt"))
            .toBe("2026-12-07T12:00:00.000Z");

        expect(formData.get("maxDownloads"))
            .toBe("10");

        expect(formData.has("expirationHours"))
            .toBe(false);

        expect(config.headers["X-Owner-Token"])
            .toBe("test-owner-token");

        expect(config.onUploadProgress)
            .toBeTypeOf("function");

        expect(result).toEqual(response);
    });

    it("should omit unlimited settings", async () => {
        api.post.mockResolvedValue({
            data: { code: "test123" }
        });

        await uploadFile(
            createTestFile(),
            "never",
            "unlimited"
        );

        const formData =
            api.post.mock.calls[0][1];

        expect(formData.has("expiresAt"))
            .toBe(false);

        expect(formData.has("maxDownloads"))
            .toBe(false);
    });

    it("should calculate upload progress", async () => {
        const onProgress = vi.fn();

        api.post.mockImplementation(
            async (url, data, config) => {
                expect(url).toBe("/files/upload");
                expect(data).toBeInstanceOf(FormData);

                config.onUploadProgress({
                    loaded: 256,
                    total: 1000
                });

                config.onUploadProgress({
                    loaded: 1000,
                    total: 1000
                });

                return {
                    data: { code: "test123" }
                };
            }
        );

        await uploadFile(
            createTestFile(),
            "24",
            "10",
            onProgress
        );

        expect(onProgress)
            .toHaveBeenNthCalledWith(1, 26);

        expect(onProgress)
            .toHaveBeenNthCalledWith(2, 100);
    });

    it("should ignore progress when total is unknown", async () => {
        const onProgress = vi.fn();

        api.post.mockResolvedValue({
            data: { code: "test123" }
        });

        await uploadFile(
            createTestFile(),
            "24",
            "10",
            onProgress
        );

        const config =
            api.post.mock.calls[0][2];

        config.onUploadProgress({
            loaded: 500
        });

        config.onUploadProgress({
            loaded: 500,
            total: 0
        });

        expect(onProgress)
            .not.toHaveBeenCalled();
    });

    it("should support uploading without a progress callback", async () => {
        api.post.mockResolvedValue({
            data: { code: "test123" }
        });

        await uploadFile(
            createTestFile(),
            "24",
            "10"
        );

        const config =
            api.post.mock.calls[0][2];

        expect(() => {
            config.onUploadProgress({
                loaded: 100,
                total: 100
            });
        }).not.toThrow();
    });

    it("should retrieve file metadata", async () => {
        const metadata = {
            code: "test123",
            originalFileName: "example.txt",
            sizeBytes: 1024,
            mimeType: "text/plain",
            downloadCount: 0
        };

        api.get.mockResolvedValue({
            data: metadata
        });

        const result = await getFileMetadata(
            "test123"
        );

        expect(api.get)
            .toHaveBeenCalledWith(
                "/files/test123"
            );

        expect(result).toEqual(metadata);
    });

    it("should request an image preview as a blob", async () => {
        const blob = new Blob(
            ["image content"],
            { type: "image/png" }
        );

        api.get.mockResolvedValue({
            data: blob
        });

        const result = await previewFile(
            "test123"
        );

        expect(api.get)
            .toHaveBeenCalledWith(
                "/files/test123/preview",
                { responseType: "blob" }
            );

        expect(result).toBe(blob);
    });

    it("should download a file as a blob", async () => {
        const blob = new Blob(
            ["file content"],
            { type: "text/plain" }
        );

        api.get.mockResolvedValue({
            data: blob
        });

        const result = await downloadFile(
            "test123"
        );

        expect(api.get)
            .toHaveBeenCalledWith(
                "/files/test123/download",
                { responseType: "blob" }
            );

        expect(result).toBe(blob);
    });

    it("should retrieve upload history with owner token", async () => {
        const files = [
            {
                code: "test123",
                originalFileName: "example.txt"
            }
        ];

        api.get.mockResolvedValue({
            data: files
        });

        const result = await getUploadHistory();

        expect(api.get)
            .toHaveBeenCalledWith(
                "/files",
                ownerHeaders
            );

        expect(result).toEqual(files);
    });

    it("should delete a file with owner token", async () => {
        api.delete.mockResolvedValue({
            status: 204,
            data: ""
        });

        const result = await deleteFile(
            "test123"
        );

        expect(api.delete)
            .toHaveBeenCalledWith(
                "/files/test123",
                ownerHeaders
            );

        expect(result).toBe("");
    });

    it("should propagate upload errors", async () => {
        api.post.mockRejectedValue(
            new Error("Upload failed")
        );

        await expect(
            uploadFile(
                createTestFile(),
                "24",
                "10"
            )
        ).rejects.toThrow("Upload failed");
    });

    it("should propagate API retrieval errors", async () => {
        api.get.mockRejectedValue(
            new Error("Network error")
        );

        await expect(
            getFileMetadata("test123")
        ).rejects.toThrow("Network error");
    });

    it("should propagate forbidden deletion errors", async () => {
        const error = {
            response: {
                status: 403
            }
        };

        api.delete.mockRejectedValue(error);

        await expect(
            deleteFile("test123")
        ).rejects.toEqual(error);
    });

    it("should encode special characters in file codes", async () => {
        api.get.mockResolvedValue({
            data: {}
        });

        api.delete.mockResolvedValue({
            data: ""
        });

        const code = "abc/123?test";

        const encoded =
            encodeURIComponent(code);

        await getFileMetadata(code);
        await previewFile(code);
        await downloadFile(code);
        await deleteFile(code);

        expect(api.get)
            .toHaveBeenNthCalledWith(
                1,
                `/files/${encoded}`
            );

        expect(api.get)
            .toHaveBeenNthCalledWith(
                2,
                `/files/${encoded}/preview`,
                { responseType: "blob" }
            );

        expect(api.get)
            .toHaveBeenNthCalledWith(
                3,
                `/files/${encoded}/download`,
                { responseType: "blob" }
            );

        expect(api.delete)
            .toHaveBeenCalledWith(
                `/files/${encoded}`,
                ownerHeaders
            );
    });

});