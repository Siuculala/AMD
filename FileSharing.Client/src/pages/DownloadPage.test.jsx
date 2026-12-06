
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
    waitFor
} from "@testing-library/react";

import {
    MemoryRouter,
    Routes,
    Route
} from "react-router-dom";

import "@testing-library/jest-dom/vitest";

import DownloadPage from "./DownloadPage";

import {
    getMockFile,
    consumeMockDownload
} from "../mocks/mockFileStorage";

vi.mock("../mocks/mockFileStorage", () => ({
    getMockFile: vi.fn(),
    consumeMockDownload: vi.fn()
}));

const createObjectURL = vi.fn();
const revokeObjectURL = vi.fn();

function createRecord(overrides = {}) {
    const file = new File(
        ["Hello FileShare"],
        "example.txt",
        { type: "text/plain" }
    );

    return {
        code: "test123",
        file,
        fileName: file.name,
        fileSize: file.size,
        fileType: file.type,
        createdAt: Date.now(),
        expiresAt: Date.now() + 86400000,
        maxDownloads: 10,
        downloadCount: 0,
        ...overrides
    };
}

function renderPage() {
    return render(
        <MemoryRouter initialEntries={["/f/test123"]}>
            <Routes>
                <Route
                    path="/f/:code"
                    element={<DownloadPage />}
                />
            </Routes>
        </MemoryRouter>
    );
}

function getDownloadButton() {
    return screen.getByRole("button", {
        name: "Download File"
    });
}

beforeEach(() => {
    vi.resetAllMocks();

    createObjectURL.mockReturnValue(
        "blob:http://localhost/test-file"
    );

    vi.stubGlobal(
        "URL",
        class extends URL {
            static createObjectURL = createObjectURL;
            static revokeObjectURL = revokeObjectURL;
        }
    );

    getMockFile.mockResolvedValue(
        createRecord()
    );

    vi.spyOn(
        HTMLAnchorElement.prototype,
        "click"
    ).mockImplementation(() => { });
});

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

describe("DownloadPage", () => {

    it("should display a loading state", () => {
        getMockFile.mockImplementation(
            () => new Promise(() => { })
        );

        renderPage();

        expect(
            screen.getByText("Loading file...")
        ).toBeInTheDocument();
    });

    it("should display available file information", async () => {
        renderPage();

        expect(
            await screen.findByText("example.txt")
        ).toBeInTheDocument();

        expect(
            screen.getByText("Available")
        ).toBeInTheDocument();

        expect(
            screen.getByText("10 / 10")
        ).toBeInTheDocument();

        expect(
            screen.getByText("Preview not available")
        ).toBeInTheDocument();

        expect(getDownloadButton()).toBeEnabled();

        expect(getMockFile)
            .toHaveBeenCalledWith("test123");
    });

    it("should display an image preview", async () => {
        const image = new File(
            ["image content"],
            "example.png",
            { type: "image/png" }
        );

        getMockFile.mockResolvedValue(
            createRecord({
                file: image,
                fileName: image.name,
                fileSize: image.size,
                fileType: image.type
            })
        );

        renderPage();

        const preview = await screen.findByRole(
            "img",
            { name: "example.png" }
        );

        expect(preview).toHaveAttribute(
            "src",
            "blob:http://localhost/test-file"
        );

        expect(createObjectURL)
            .toHaveBeenCalledWith(image);
    });

    it("should display unlimited download settings", async () => {
        getMockFile.mockResolvedValue(
            createRecord({
                expiresAt: null,
                maxDownloads: null
            })
        );

        renderPage();

        expect(
            await screen.findByText("Unlimited")
        ).toBeInTheDocument();

        expect(
            screen.getByText("Never")
        ).toBeInTheDocument();
    });

    it("should handle a missing file", async () => {
        getMockFile.mockResolvedValue(null);

        renderPage();

        expect(
            await screen.findByText("File Unavailable")
        ).toBeInTheDocument();

        expect(
            screen.getByText("This file does not exist.")
        ).toBeInTheDocument();

        expect(
            screen.queryByRole("button", {
                name: "Download File"
            })
        ).not.toBeInTheDocument();
    });

    it("should handle an expired file", async () => {
        getMockFile.mockResolvedValue(
            createRecord({
                expiresAt: Date.now() - 1000
            })
        );

        renderPage();

        expect(
            await screen.findByText(
                "This file has expired."
            )
        ).toBeInTheDocument();
    });

    it("should block files with no downloads remaining", async () => {
        getMockFile.mockResolvedValue(
            createRecord({
                maxDownloads: 1,
                downloadCount: 1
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

    it("should handle file loading errors", async () => {
        getMockFile.mockRejectedValue(
            new Error("Storage error")
        );

        vi.spyOn(console, "error")
            .mockImplementation(() => { });

        renderPage();

        expect(
            await screen.findByText(
                "Unable to load this file."
            )
        ).toBeInTheDocument();
    });

    it("should download a file and update remaining downloads", async () => {
        consumeMockDownload.mockResolvedValue({
            status: "available",
            record: createRecord({
                downloadCount: 1
            })
        });

        renderPage();

        await screen.findByText("example.txt");

        fireEvent.click(getDownloadButton());

        expect(
            await screen.findByText("9 / 10")
        ).toBeInTheDocument();

        expect(consumeMockDownload)
            .toHaveBeenCalledWith("test123");

        expect(
            HTMLAnchorElement.prototype.click
        ).toHaveBeenCalledTimes(1);
    });

    it("should block further downloads after the last download", async () => {
        getMockFile.mockResolvedValue(
            createRecord({
                maxDownloads: 1,
                downloadCount: 0
            })
        );

        consumeMockDownload.mockResolvedValue({
            status: "available",
            record: createRecord({
                maxDownloads: 1,
                downloadCount: 1
            })
        });

        renderPage();

        await screen.findByText("example.txt");

        fireEvent.click(getDownloadButton());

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

    it("should reject a download that becomes unavailable", async () => {
        consumeMockDownload.mockResolvedValue({
            status: "expired"
        });

        renderPage();

        await screen.findByText("example.txt");

        fireEvent.click(getDownloadButton());

        expect(
            await screen.findByText(
                "This file has expired."
            )
        ).toBeInTheDocument();

        expect(
            HTMLAnchorElement.prototype.click
        ).not.toHaveBeenCalled();
    });

    it("should handle download errors", async () => {
        consumeMockDownload.mockRejectedValue(
            new Error("Download failed")
        );

        vi.spyOn(console, "error")
            .mockImplementation(() => { });

        renderPage();

        await screen.findByText("example.txt");

        fireEvent.click(getDownloadButton());

        expect(
            await screen.findByRole("alert")
        ).toHaveTextContent(
            "Unable to download the file. Please try again."
        );

        await waitFor(() => {
            expect(getDownloadButton()).toBeEnabled();
        });
    });

    it("should release the object URL when unmounted", async () => {
        const { unmount } = renderPage();

        await screen.findByText("example.txt");

        unmount();

        expect(revokeObjectURL)
            .toHaveBeenCalledWith(
                "blob:http://localhost/test-file"
            );
    });

});
