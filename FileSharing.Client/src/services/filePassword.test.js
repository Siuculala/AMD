import { beforeEach, describe, expect, it, vi } from "vitest";
import { Buffer } from "node:buffer";

import api from "./api";

import {
    uploadFile,
    previewFile,
    downloadFile
} from "./fileService";

vi.mock("./api", () => ({
    default: {
        post: vi.fn(),
        get: vi.fn()
    }
}));

vi.mock("../utils/ownerToken", () => ({
    getOwnerToken: () => "test-owner-token"
}));

describe("Password Protection API", () => {
    beforeEach(() => {
        vi.resetAllMocks();

        api.post.mockResolvedValue({
            data: { code: "password-test" }
        });

        api.get.mockResolvedValue({
            data: new Blob(["test"])
        });
    });

    it("includes the optional password during upload", async () => {
        const file = new File(["test"], "sample.txt");

        await uploadFile(
            file,
            "24",
            "10",
            undefined,
            "SecurePassword123"
        );

        const formData = api.post.mock.calls[0][1];

        expect(formData.get("password"))
            .toBe("SecurePassword123");
    });

    it("omits password for public uploads", async () => {
        const file = new File(["test"], "sample.txt");

        await uploadFile(file, "never", "unlimited");

        const formData = api.post.mock.calls[0][1];

        expect(formData.has("password")).toBe(false);
    });

    it("sends a password header for protected previews", async () => {
        const password = "SecurePassword123";

        await previewFile("protected", password);

        expect(api.get).toHaveBeenCalledWith(
            "/files/protected/preview",
            {
                responseType: "blob",
                headers: {
                    "X-File-Password":
                        Buffer.from(password, "utf8")
                            .toString("base64")
                }
            }
        );
    });

    it("sends a password header for protected downloads", async () => {
        const password = "SecurePassword123";

        await downloadFile("protected", password);

        expect(api.get).toHaveBeenCalledWith(
            "/files/protected/download",
            {
                responseType: "blob",
                headers: {
                    "X-File-Password":
                        Buffer.from(password, "utf8")
                            .toString("base64")
                }
            }
        );
    });

    it("encodes Unicode passwords correctly", async () => {
        const password = "M\u1EADtKh\u1EA9u2026";

        await downloadFile("protected", password);

        const options = api.get.mock.calls[0][1];

        expect(options.headers["X-File-Password"])
            .toBe(
                Buffer.from(password, "utf8")
                    .toString("base64")
            );
    });

    it("does not send password headers for public files", async () => {
        await previewFile("public");
        await downloadFile("public");

        expect(api.get).toHaveBeenNthCalledWith(
            1,
            "/files/public/preview",
            { responseType: "blob" }
        );

        expect(api.get).toHaveBeenNthCalledWith(
            2,
            "/files/public/download",
            { responseType: "blob" }
        );
    });
});