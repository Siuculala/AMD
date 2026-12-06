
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
    waitFor,
    within,
    act
} from "@testing-library/react";

import { MemoryRouter } from "react-router-dom";

import "@testing-library/jest-dom/vitest";

import HistoryPage from "./HistoryPage";

import {
    getAllMockFiles,
    deleteMockFile
} from "../mocks/mockFileStorage";

vi.mock("../mocks/mockFileStorage", () => ({
    getAllMockFiles: vi.fn(),
    deleteMockFile: vi.fn()
}));

const originalClipboard =
    Object.getOwnPropertyDescriptor(
        navigator,
        "clipboard"
    );

const writeText = vi.fn();

function createRecord(overrides = {}) {
    return {
        code: "test123",
        fileName: "example.txt",
        fileSize: 1024,
        fileType: "text/plain",
        createdAt: Date.now(),
        expiresAt: Date.now() + 86400000,
        maxDownloads: 10,
        downloadCount: 2,
        ...overrides
    };
}

function renderPage() {
    return render(
        <MemoryRouter>
            <HistoryPage />
        </MemoryRouter>
    );
}

function getFileRow(name) {
    return screen
        .getByText(name)
        .closest(".history-item");
}

function getStat(label) {
    return screen
        .getByText(label)
        .closest(".stat-card")
        .querySelector("strong");
}

beforeEach(() => {
    vi.resetAllMocks();

    getAllMockFiles.mockResolvedValue([
        createRecord()
    ]);

    deleteMockFile.mockResolvedValue(undefined);

    writeText.mockResolvedValue(undefined);

    Object.defineProperty(
        navigator,
        "clipboard",
        {
            configurable: true,
            value: { writeText }
        }
    );
});

afterEach(() => {
    cleanup();

    vi.useRealTimers();
    vi.restoreAllMocks();

    if (originalClipboard) {
        Object.defineProperty(
            navigator,
            "clipboard",
            originalClipboard
        );
    } else {
        Reflect.deleteProperty(
            navigator,
            "clipboard"
        );
    }
});

describe("HistoryPage", () => {

    it("should display the loading state", () => {
        getAllMockFiles.mockImplementation(
            () => new Promise(() => { })
        );

        renderPage();

        expect(
            screen.getByText("Loading files...")
        ).toBeInTheDocument();
    });

    it("should display an empty history", async () => {
        getAllMockFiles.mockResolvedValue([]);

        renderPage();

        expect(
            await screen.findByText(
                "No files uploaded yet"
            )
        ).toBeInTheDocument();

        expect(getStat("Total Files"))
            .toHaveTextContent(/^0$/);

        expect(getStat("Active Files"))
            .toHaveTextContent(/^0$/);

        expect(getStat("Total Downloads"))
            .toHaveTextContent(/^0$/);
    });

    it("should display file information and statistics", async () => {
        getAllMockFiles.mockResolvedValue([
            createRecord(),

            createRecord({
                code: "expired123",
                fileName: "expired.pdf",
                expiresAt: Date.now() - 1000,
                downloadCount: 1
            }),

            createRecord({
                code: "limit123",
                fileName: "limited.zip",
                maxDownloads: 5,
                downloadCount: 5
            }),

            createRecord({
                code: "unlimited123",
                fileName: "unlimited.png",
                expiresAt: null,
                maxDownloads: null,
                downloadCount: 3
            })
        ]);

        renderPage();

        await screen.findByText("example.txt");

        expect(getStat("Total Files"))
            .toHaveTextContent(/^4$/);

        expect(getStat("Active Files"))
            .toHaveTextContent(/^2$/);

        expect(getStat("Total Downloads"))
            .toHaveTextContent(/^11$/);

        expect(
            within(getFileRow("example.txt"))
                .getByText("Active")
        ).toBeInTheDocument();

        expect(
            within(getFileRow("expired.pdf"))
                .getByText("Expired")
        ).toBeInTheDocument();

        expect(
            within(getFileRow("limited.zip"))
                .getByText("Limit reached")
        ).toBeInTheDocument();

        expect(
            within(getFileRow("unlimited.png"))
                .getByText(/Downloads: 3 \/ Unlimited/)
        ).toBeInTheDocument();

        expect(
            within(getFileRow("example.txt"))
                .getByText("1.00 KB")
        ).toBeInTheDocument();
    });

    it("should search files without case sensitivity", async () => {
        getAllMockFiles.mockResolvedValue([
            createRecord({
                fileName: "report.pdf"
            }),

            createRecord({
                code: "image123",
                fileName: "photo.jpg"
            })
        ]);

        renderPage();

        await screen.findByText("report.pdf");

        fireEvent.change(
            screen.getByRole("searchbox", {
                name: "Search files"
            }),
            {
                target: { value: " REPORT " }
            }
        );

        expect(
            screen.getByText("report.pdf")
        ).toBeInTheDocument();

        expect(
            screen.queryByText("photo.jpg")
        ).not.toBeInTheDocument();
    });

    it("should display no matching files", async () => {
        renderPage();

        await screen.findByText("example.txt");

        fireEvent.change(
            screen.getByRole("searchbox"),
            {
                target: {
                    value: "not-found"
                }
            }
        );

        expect(
            screen.getByText("No matching files")
        ).toBeInTheDocument();

        expect(
            screen.getByText("Try another search.")
        ).toBeInTheDocument();
    });

    it("should provide upload and download links", async () => {
        renderPage();

        await screen.findByText("example.txt");

        expect(
            screen.getByRole("link", {
                name: "New Upload"
            })
        ).toHaveAttribute("href", "/");

        const openLink = screen.getByRole(
            "link",
            { name: "Open file" }
        );

        expect(openLink)
            .toHaveAttribute("href", "/f/test123");

        expect(openLink)
            .toHaveAttribute("target", "_blank");
    });

    it("should copy the share link", async () => {
        renderPage();

        await screen.findByText("example.txt");

        const copyButton = screen.getByRole(
            "button",
            { name: "Copy share link" }
        );

        fireEvent.click(copyButton);

        await waitFor(() => {
            expect(writeText)
                .toHaveBeenCalledWith(
                    `${window.location.origin}/f/test123`
                );

            expect(
                copyButton.querySelector(".lucide-check")
            ).toBeInTheDocument();
        });
    });

    it("should handle clipboard errors", async () => {
        writeText.mockRejectedValue(
            new Error("Clipboard unavailable")
        );

        renderPage();

        await screen.findByText("example.txt");

        fireEvent.click(
            screen.getByRole("button", {
                name: "Copy share link"
            })
        );

        expect(
            await screen.findByRole("alert")
        ).toHaveTextContent(
            "Unable to copy the link."
        );
    });

    it("should cancel deletion", async () => {
        vi.spyOn(window, "confirm")
            .mockReturnValue(false);

        renderPage();

        await screen.findByText("example.txt");

        fireEvent.click(
            screen.getByRole("button", {
                name: "Delete file"
            })
        );

        expect(window.confirm)
            .toHaveBeenCalled();

        expect(deleteMockFile)
            .not.toHaveBeenCalled();

        expect(
            screen.getByText("example.txt")
        ).toBeInTheDocument();
    });

    it("should delete a file and update statistics", async () => {
        vi.spyOn(window, "confirm")
            .mockReturnValue(true);

        renderPage();

        await screen.findByText("example.txt");

        fireEvent.click(
            screen.getByRole("button", {
                name: "Delete file"
            })
        );

        expect(
            await screen.findByText(
                "No files uploaded yet"
            )
        ).toBeInTheDocument();

        expect(deleteMockFile)
            .toHaveBeenCalledWith("test123");

        expect(
            screen.queryByText("example.txt")
        ).not.toBeInTheDocument();

        expect(getStat("Total Files"))
            .toHaveTextContent(/^0$/);

        expect(getStat("Total Downloads"))
            .toHaveTextContent(/^0$/);
    });

    it("should handle deletion errors", async () => {
        vi.spyOn(window, "confirm")
            .mockReturnValue(true);

        vi.spyOn(console, "error")
            .mockImplementation(() => { });

        deleteMockFile.mockRejectedValue(
            new Error("Delete failed")
        );

        renderPage();

        await screen.findByText("example.txt");

        fireEvent.click(
            screen.getByRole("button", {
                name: "Delete file"
            })
        );

        expect(
            await screen.findByRole("alert")
        ).toHaveTextContent(
            "Unable to delete the file."
        );

        expect(
            screen.getByText("example.txt")
        ).toBeInTheDocument();
    });

    it("should handle history loading errors", async () => {
        vi.spyOn(console, "error")
            .mockImplementation(() => { });

        getAllMockFiles.mockRejectedValue(
            new Error("Storage failed")
        );

        renderPage();

        expect(
            await screen.findByRole("alert")
        ).toHaveTextContent(
            "Unable to load upload history."
        );
    });

    it("should automatically update expired file status", async () => {
        vi.useFakeTimers();

        getAllMockFiles.mockResolvedValue([
            createRecord({
                expiresAt: Date.now() + 2000
            })
        ]);

        await act(async () => {
            renderPage();
        });

        expect(
            screen.getByText("Active", {
                exact: true
            })
        ).toBeInTheDocument();

        await act(async () => {
            vi.advanceTimersByTime(3000);
        });

        expect(
            screen.getByText("Expired", {
                exact: true
            })
        ).toBeInTheDocument();

        expect(getStat("Active Files"))
            .toHaveTextContent(/^0$/);
    });

});
