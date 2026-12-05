
import { describe, it, expect } from "vitest";

import {
    MAX_FILE_SIZE,
    validateFile,
    formatFileSize
} from "./fileValidation";

describe("File Validation", () => {

    it("should reject a missing file", () => {
        expect(validateFile(null)).toBe(
            "Please select a file."
        );
    });

    it("should reject an empty file", () => {
        const file = {
            name: "empty.txt",
            size: 0
        };

        expect(validateFile(file)).toBe(
            "The selected file is empty."
        );
    });

    it("should accept a valid file", () => {
        const file = {
            name: "images.jpg",
            size: 1024
        };

        expect(validateFile(file)).toBeNull();
    });

    it("should accept a file of exactly 10 MB", () => {
        const file = {
            name: "document.pdf",
            size: MAX_FILE_SIZE
        };

        expect(validateFile(file)).toBeNull();
    });

    it("should reject a file larger than 10 MB", () => {
        const file = {
            name: "large.zip",
            size: MAX_FILE_SIZE + 1
        };

        expect(validateFile(file)).toBe(
            "File size must not exceed 10 MB."
        );
    });

});

describe("File Size Formatting", () => {

    it("should format zero bytes", () => {
        expect(formatFileSize(0)).toBe(
            "0 Bytes"
        );
    });

    it("should format bytes correctly", () => {
        expect(formatFileSize(500)).toBe(
            "500.00 Bytes"
        );
    });

    it("should format kilobytes correctly", () => {
        expect(formatFileSize(1024)).toBe(
            "1.00 KB"
        );
    });

    it("should format megabytes correctly", () => {
        expect(
            formatFileSize(1024 * 1024)
        ).toBe("1.00 MB");
    });

    it("should format gigabytes correctly", () => {
        expect(
            formatFileSize(1024 * 1024 * 1024)
        ).toBe("1.00 GB");
    });

});
