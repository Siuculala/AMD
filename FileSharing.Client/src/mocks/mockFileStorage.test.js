
// @vitest-environment node

import {
    describe,
    it,
    expect,
    vi,
    beforeEach,
    afterEach
} from "vitest";

import { IDBFactory } from "fake-indexeddb";
import { File } from "node:buffer";

import {
    saveMockFile,
    getMockFile,
    consumeMockDownload,
    getAllMockFiles,
    deleteMockFile
} from "./mockFileStorage";

beforeEach(() => {
    vi.stubGlobal(
        "indexedDB",
        new IDBFactory()
    );
});

afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

function createTestFile(name = "example.txt") {
    return new File(
        ["Hello FileShare"],
        name,
        {
            type: "text/plain"
        }
    );
}

describe("IndexedDB File Storage", () => {

    it("should save a file with correct metadata", async () => {
        const file = createTestFile();

        const record = await saveMockFile(
            file,
            "24",
            "10"
        );

        expect(record.code).toHaveLength(12);
        expect(record.fileName).toBe("example.txt");
        expect(record.fileSize).toBe(file.size);
        expect(record.fileType).toBe("text/plain");
        expect(record.maxDownloads).toBe(10);
        expect(record.downloadCount).toBe(0);

        expect(record.expiresAt).toBe(
            record.createdAt + 24 * 60 * 60 * 1000
        );
    });

    it("should retrieve the stored file", async () => {
        const file = createTestFile();

        const saved = await saveMockFile(
            file,
            "24",
            "10"
        );

        const result = await getMockFile(saved.code);

        expect(result).not.toBeNull();
        expect(result.code).toBe(saved.code);
        expect(result.fileName).toBe(file.name);
        expect(result.fileSize).toBe(file.size);

        expect(await result.file.text()).toBe(
            "Hello FileShare"
        );
    });

    it("should return null for an invalid code", async () => {
        const result = await getMockFile(
            "invalid-code"
        );

        expect(result).toBeNull();
    });

    it("should support never expiration and unlimited downloads", async () => {
        const record = await saveMockFile(
            createTestFile(),
            "never",
            "unlimited"
        );

        expect(record.expiresAt).toBeNull();
        expect(record.maxDownloads).toBeNull();
    });

    it("should return files in newest-first order", async () => {
        const clock = vi.spyOn(Date, "now");

        clock.mockReturnValue(100000);

        const first = await saveMockFile(
            createTestFile("first.txt"),
            "24",
            "10"
        );

        clock.mockReturnValue(200000);

        const second = await saveMockFile(
            createTestFile("second.txt"),
            "24",
            "10"
        );

        const files = await getAllMockFiles();

        expect(files).toHaveLength(2);
        expect(files[0].code).toBe(second.code);
        expect(files[1].code).toBe(first.code);
    });

    it("should increase download count after a download", async () => {
        const record = await saveMockFile(
            createTestFile(),
            "24",
            "10"
        );

        const result = await consumeMockDownload(
            record.code
        );

        expect(result.status).toBe("available");

        expect(
            result.record.downloadCount
        ).toBe(1);

        const updated = await getMockFile(
            record.code
        );

        expect(updated.downloadCount).toBe(1);
    });

    it("should block downloads when the limit is reached", async () => {
        const record = await saveMockFile(
            createTestFile(),
            "24",
            "1"
        );

        const first = await consumeMockDownload(
            record.code
        );

        const second = await consumeMockDownload(
            record.code
        );

        expect(first.status).toBe("available");
        expect(second.status).toBe("limit");

        const updated = await getMockFile(
            record.code
        );

        expect(updated.downloadCount).toBe(1);
    });

    it("should block downloads when a file expires", async () => {
        const record = await saveMockFile(
            createTestFile(),
            "1",
            "10"
        );

        vi.spyOn(Date, "now").mockReturnValue(
            record.expiresAt + 1000
        );

        const result = await consumeMockDownload(
            record.code
        );

        expect(result.status).toBe("expired");

        const updated = await getMockFile(
            record.code
        );

        expect(updated.downloadCount).toBe(0);
    });

    it("should allow unlimited downloads", async () => {
        const record = await saveMockFile(
            createTestFile(),
            "never",
            "unlimited"
        );

        for (let i = 0; i < 5; i++) {
            const result = await consumeMockDownload(
                record.code
            );

            expect(result.status).toBe(
                "available"
            );
        }

        const updated = await getMockFile(
            record.code
        );

        expect(updated.downloadCount).toBe(5);
        expect(updated.maxDownloads).toBeNull();
    });

    it("should delete a stored file", async () => {
        const record = await saveMockFile(
            createTestFile(),
            "24",
            "10"
        );

        await deleteMockFile(record.code);

        const result = await getMockFile(
            record.code
        );

        expect(result).toBeNull();

        const files = await getAllMockFiles();

        expect(files).toHaveLength(0);
    });

    it("should reject downloads for missing files", async () => {
        const result = await consumeMockDownload(
            "invalid-code"
        );

        expect(result.status).toBe("missing");
    });

    it("should prevent concurrent downloads from exceeding the limit", async () => {
        const record = await saveMockFile(
            createTestFile(),
            "24",
            "1"
        );

        const results = await Promise.all([
            consumeMockDownload(record.code),
            consumeMockDownload(record.code)
        ]);

        const statuses = results.map(
            (result) => result.status
        );

        expect(statuses.sort()).toEqual([
            "available",
            "limit"
        ]);

        const updated = await getMockFile(
            record.code
        );

        expect(updated.downloadCount).toBe(1);
    });

});
