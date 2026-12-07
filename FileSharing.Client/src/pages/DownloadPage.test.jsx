
// @vitest-environment jsdom

import {
    describe,
    it,
    expect,
    vi,
    beforeEach,
    afterEach
} from "vitest";

import {
    render,
    screen,
    fireEvent,
    cleanup,
    act
} from "@testing-library/react";

import "@testing-library/jest-dom/vitest";

import {
    MemoryRouter,
    Routes,
    Route
} from "react-router-dom";

import DownloadPage from "./DownloadPage";

import {
    getFileMetadata,
    previewFile,
    downloadFile
} from "../services/fileService";

vi.mock("../services/fileService", () => ({
    getFileMetadata: vi.fn(),
    previewFile: vi.fn(),
    downloadFile: vi.fn()
}));

const createObjectURL = vi.fn();
const revokeObjectURL = vi.fn();

const previewBlob = new Blob(
    ["Preview content"],
    { type: "image/png" }
);

const downloadBlob = new Blob(
    ["Download content"],
    { type: "image/png" }
);

function createRecord(overrides = {}) {
    return {
        id: 1,
        code: "test123",
        originalFileName: "example.png",
        mimeType: "image/png",
        sizeBytes: 2048,
        isImage: true,
        createdAt: new Date().toISOString(),
        expiresAt: new Date(
            Date.now() + 86400000
        ).toISOString(),
        maxDownloads: 5,
        downloadCount: 0,
        ...overrides
    };
}

beforeEach(() => {
    vi.resetAllMocks();

    getFileMetadata.mockResolvedValue(
        createRecord()
    );

    previewFile.mockResolvedValue(
        previewBlob
    );

    downloadFile.mockResolvedValue(
        downloadBlob
    );

    createObjectURL.mockImplementation(
        (blob) =>
            blob === previewBlob
                ? "blob:preview"
                : "blob:download"
    );

    vi.stubGlobal(
        "URL",
        class extends URL {
            static createObjectURL = createObjectURL;
            static revokeObjectURL = revokeObjectURL;
        }
    );

    vi.spyOn(
        HTMLAnchorElement.prototype,
        "click"
    ).mockImplementation(() => {});
});

afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

function renderPage(code = "test123") {
    return render(
        <MemoryRouter
            initialEntries={[`/f/${code}`]}
        >
            <Routes>
                <Route
                    path="/f/:code"
                    element={<DownloadPage />}
                />

                <Route
                    path="/"
                    element={<h1>Upload Page</h1>}
                />
            </Routes>
        </MemoryRouter>
    );
}

async function waitForFile() {
    return screen.findByRole("button", {
        name: "Download File"
    });
}

async function clickDownload() {
    const button = screen.getByRole("button", {
        name: "Download File"
    });

    vi.useFakeTimers();

    try {
        await act(async () => {
            fireEvent.click(button);
        });

        act(() => {
            vi.advanceTimersByTime(1000);
        });
    } finally {
        vi.useRealTimers();
    }
}

describe("DownloadPage API Integration", () => {

    it("should display the loading state", () => {
        getFileMetadata.mockImplementation(
            () => new Promise(() => {})
        );

        renderPage();

        expect(
            screen.getByText("Loading file...")
        ).toBeInTheDocument();

        expect(getFileMetadata)
            .toHaveBeenCalledWith("test123");
    });

    it("should display file metadata from the server", async () => {
        renderPage();

        await waitForFile();

        expect(
            screen.getByText("example.png")
        ).toBeInTheDocument();

        expect(
            screen.getByText("2.00 KB")
        ).toBeInTheDocument();

        expect(
            screen.getByText("image/png")
        ).toBeInTheDocument();

        expect(
            screen.getByText("Available")
        ).toBeInTheDocument();

        expect(
            screen.getByText("5 / 5")
        ).toBeInTheDocument();
    });

    it("should retrieve and display an image preview", async () => {
        renderPage();

        const image = await screen.findByRole(
            "img",
            {
                name: "example.png"
            }
        );

        expect(previewFile)
            .toHaveBeenCalledWith("test123");

        expect(createObjectURL)
            .toHaveBeenCalledTimes(1);

        expect(
            createObjectURL.mock.calls[0][0]
        ).toBe(previewBlob);

        expect(image)
            .toHaveAttribute(
                "src",
                "blob:preview"
            );

        expect(downloadFile)
            .not.toHaveBeenCalled();
    });

    it("should not request a preview for non-image files", async () => {
        getFileMetadata.mockResolvedValue(
            createRecord({
                originalFileName: "report.pdf",
                mimeType: "application/pdf",
                isImage: false
            })
        );

        renderPage();

        await waitForFile();

        expect(
            screen.getByText("report.pdf")
        ).toBeInTheDocument();

        expect(
            screen.getByText(
                "Preview not available"
            )
        ).toBeInTheDocument();

        expect(previewFile)
            .not.toHaveBeenCalled();

        expect(
            screen.queryByRole("img")
        ).not.toBeInTheDocument();
    });

    it("should allow downloading when image preview fails", async () => {
        previewFile.mockRejectedValue({
            response: {
                status: 415
            }
        });

        renderPage();

        const button = await waitForFile();

        expect(
            screen.getByText(
                "Preview not available"
            )
        ).toBeInTheDocument();

        expect(button).toBeEnabled();
    });

    it("should display unlimited expiration and downloads", async () => {
        getFileMetadata.mockResolvedValue(
            createRecord({
                expiresAt: null,
                maxDownloads: null
            })
        );

        renderPage();

        await waitForFile();

        expect(
            screen.getByText("Never")
        ).toBeInTheDocument();

        expect(
            screen.getByText("Unlimited")
        ).toBeInTheDocument();
    });

    it("should display an expired file state", async () => {
        getFileMetadata.mockResolvedValue(
            createRecord({
                expiresAt: new Date(
                    Date.now() - 60000
                ).toISOString()
            })
        );

        renderPage();

        expect(
            await screen.findByText(
                "This file has expired."
            )
        ).toBeInTheDocument();

        expect(
            screen.queryByRole("button", {
                name: "Download File"
            })
        ).not.toBeInTheDocument();

        expect(previewFile)
            .not.toHaveBeenCalled();
    });

    it("should display an exhausted download limit", async () => {
        getFileMetadata.mockResolvedValue(
            createRecord({
                maxDownloads: 5,
                downloadCount: 5
            })
        );

        renderPage();

        expect(
            await screen.findByText(
                "Download limit reached."
            )
        ).toBeInTheDocument();

        expect(
            screen.queryByRole("button", {
                name: "Download File"
            })
        ).not.toBeInTheDocument();
    });

    it("should handle unavailable files returned by HTTP 404", async () => {
        getFileMetadata.mockRejectedValue({
            response: {
                status: 404
            }
        });

        renderPage();

        expect(
            await screen.findByText(
                "File Unavailable"
            )
        ).toBeInTheDocument();

        expect(
            screen.getByText(
                "This file does not exist, has expired, or has reached its download limit."
            )
        ).toBeInTheDocument();

        expect(
            screen.getByRole("link", {
                name: "Upload a New File"
            })
        ).toHaveAttribute("href", "/");

        expect(previewFile)
            .not.toHaveBeenCalled();
    });

    it("should handle HTTP 410 responses", async () => {
        getFileMetadata.mockRejectedValue({
            response: {
                status: 410
            }
        });

        renderPage();

        expect(
            await screen.findByText(
                "This file has expired."
            )
        ).toBeInTheDocument();
    });

    it("should handle network errors when loading metadata", async () => {
        getFileMetadata.mockRejectedValue(
            new Error("Network error")
        );

        renderPage();

        expect(
            await screen.findByText(
                "Unable to connect to the server."
            )
        ).toBeInTheDocument();

        expect(
            screen.getByText("File Unavailable")
        ).toBeInTheDocument();
    });

    it("should download a file and refresh its server download count", async () => {
        getFileMetadata
            .mockResolvedValueOnce(
                createRecord({
                    downloadCount: 0
                })
            )
            .mockResolvedValueOnce(
                createRecord({
                    downloadCount: 1
                })
            );

        renderPage();

        await waitForFile();

        await clickDownload();

        expect(downloadFile)
            .toHaveBeenCalledTimes(1);

        expect(downloadFile)
            .toHaveBeenCalledWith("test123");

        expect(createObjectURL)
            .toHaveBeenCalledTimes(2);

        expect(
            createObjectURL.mock.calls[0][0]
        ).toBe(previewBlob);

        expect(
            createObjectURL.mock.calls[1][0]
        ).toBe(downloadBlob);

        expect(
            HTMLAnchorElement.prototype.click
        ).toHaveBeenCalledTimes(1);

        const link =
            HTMLAnchorElement.prototype.click
                .mock.instances[0];

        expect(link.download)
            .toBe("example.png");

        expect(link.href)
            .toBe("blob:download");

        expect(getFileMetadata)
            .toHaveBeenCalledTimes(2);

        expect(
            screen.getByText("4 / 5")
        ).toBeInTheDocument();

        expect(revokeObjectURL)
            .toHaveBeenCalledWith(
                "blob:download"
            );
    });

    it("should disable further downloads after the last allowed download", async () => {
        getFileMetadata.mockResolvedValue(
            createRecord({
                maxDownloads: 1,
                downloadCount: 0
            })
        );

        renderPage();

        await waitForFile();

        await clickDownload();

        expect(downloadFile)
            .toHaveBeenCalledTimes(1);

        expect(
            screen.getByText(
                "Download limit reached."
            )
        ).toBeInTheDocument();

        expect(
            screen.queryByRole("button", {
                name: "Download File"
            })
        ).not.toBeInTheDocument();
    });

    it("should handle files becoming unavailable during a download", async () => {
        downloadFile.mockRejectedValue({
            response: {
                status: 404
            }
        });

        renderPage();

        await waitForFile();

        expect(createObjectURL)
            .toHaveBeenCalledTimes(1);

        expect(
            createObjectURL.mock.calls[0][0]
        ).toBe(previewBlob);

        createObjectURL.mockClear();

        await clickDownload();

        expect(downloadFile)
            .toHaveBeenCalledTimes(1);

        expect(downloadFile)
            .toHaveBeenCalledWith("test123");

        expect(
            screen.getByText("File Unavailable")
        ).toBeInTheDocument();

        expect(
            HTMLAnchorElement.prototype.click
        ).not.toHaveBeenCalled();

        expect(createObjectURL)
            .not.toHaveBeenCalled();

        expect(
            screen.queryByRole("button", {
                name: "Download File"
            })
        ).not.toBeInTheDocument();
    });

    it("should handle server errors without decreasing the download count", async () => {
        downloadFile.mockRejectedValue({
            response: {
                status: 500
            }
        });

        renderPage();

        await waitForFile();

        await clickDownload();

        expect(
            screen.getByRole("alert")
        ).toHaveTextContent(
            "Server error. Please try again later."
        );

        expect(
            screen.getByText("5 / 5")
        ).toBeInTheDocument();

        expect(
            screen.getByRole("button", {
                name: "Download File"
            })
        ).toBeEnabled();
    });

    it("should handle a file becoming unavailable during metadata refresh", async () => {
        getFileMetadata
            .mockResolvedValueOnce(
                createRecord()
            )
            .mockRejectedValueOnce({
                response: {
                    status: 404
                }
            });

        renderPage();

        await waitForFile();

        await clickDownload();

        expect(downloadFile)
            .toHaveBeenCalledTimes(1);

        expect(
            HTMLAnchorElement.prototype.click
        ).toHaveBeenCalledTimes(1);

        expect(
            screen.getByText("File Unavailable")
        ).toBeInTheDocument();
    });

    it("should revoke the image preview URL when leaving the page", async () => {
        const { unmount } = renderPage();

        await screen.findByRole("img", {
            name: "example.png"
        });

        unmount();

        expect(revokeObjectURL)
            .toHaveBeenCalledWith(
                "blob:preview"
            );
    });

});