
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
    act,
    within
} from "@testing-library/react";

import "@testing-library/jest-dom/vitest";

import { MemoryRouter } from "react-router-dom";

import HistoryPage from "./HistoryPage";

import {
    getUploadHistory,
    deleteFile
} from "../services/fileService";

vi.mock("../services/fileService", () => ({
    getUploadHistory: vi.fn(),
    deleteFile: vi.fn()
}));

const writeText = vi.fn();

const originalClipboard =
    Object.getOwnPropertyDescriptor(
        navigator,
        "clipboard"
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
        maxDownloads: 10,
        downloadCount: 2,
        ...overrides
    };
}

function createRecords() {
    return [
        createRecord(),
        createRecord({
            id: 2,
            code: "report456",
            originalFileName: "report.pdf",
            mimeType: "application/pdf",
            sizeBytes: 4096,
            isImage: false,
            downloadCount: 3,
            maxDownloads: null,
            expiresAt: null,
            createdAt: new Date(
                Date.now() - 3600000
            ).toISOString()
        }),
        createRecord({
            id: 3,
            code: "expired789",
            originalFileName: "expired.txt",
            mimeType: "text/plain",
            sizeBytes: 1024,
            isImage: false,
            downloadCount: 1,
            expiresAt: new Date(
                Date.now() - 60000
            ).toISOString(),
            createdAt: new Date(
                Date.now() - 7200000
            ).toISOString()
        })
    ];
}

beforeEach(() => {
    vi.resetAllMocks();

    getUploadHistory.mockResolvedValue(
        createRecords()
    );

    deleteFile.mockResolvedValue("");

    writeText.mockResolvedValue(undefined);

    Object.defineProperty(
        navigator,
        "clipboard",
        {
            configurable: true,
            value: { writeText }
        }
    );

    vi.spyOn(
        window,
        "confirm"
    ).mockReturnValue(true);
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

function renderPage() {
    return render(
        <MemoryRouter>
            <HistoryPage />
        </MemoryRouter>
    );
}

async function waitForHistory() {
    return screen.findByText("example.png");
}

function getFileRow(fileName) {
    return screen
        .getByText(fileName)
        .closest(".history-item");
}

function getStat(label) {
    return screen
        .getByText(label)
        .closest(".stat-card");
}

describe("HistoryPage API Integration", () => {

    it("should display the loading state", () => {
        getUploadHistory.mockImplementation(
            () => new Promise(() => {})
        );

        renderPage();

        expect(
            screen.getByText("Loading files...")
        ).toBeInTheDocument();

        expect(getUploadHistory)
            .toHaveBeenCalledTimes(1);
    });

    it("should display upload history from the server", async () => {
        renderPage();

        await waitForHistory();

        expect(
            screen.getByText("Upload History")
        ).toBeInTheDocument();

        expect(
            screen.getByText("example.png")
        ).toBeInTheDocument();

        expect(
            screen.getByText("report.pdf")
        ).toBeInTheDocument();

        expect(
            screen.getByText("expired.txt")
        ).toBeInTheDocument();

        expect(
            screen.getByText("2.00 KB")
        ).toBeInTheDocument();
    });

    it("should display an empty history", async () => {
        getUploadHistory.mockResolvedValue([]);

        renderPage();

        expect(
            await screen.findByText(
                "No files uploaded yet"
            )
        ).toBeInTheDocument();

        expect(
            screen.getByText(
                "Upload a file to get started."
            )
        ).toBeInTheDocument();
    });

    it("should calculate history statistics correctly", async () => {
        renderPage();

        await waitForHistory();

        expect(
            within(
                getStat("Total Files")
            ).getByText("3")
        ).toBeInTheDocument();

        expect(
            within(
                getStat("Active Files")
            ).getByText("2")
        ).toBeInTheDocument();

        expect(
            within(
                getStat("Total Downloads")
            ).getByText("6")
        ).toBeInTheDocument();
    });

    it("should sort uploaded files from newest to oldest", async () => {
        getUploadHistory.mockResolvedValue(
            createRecords().reverse()
        );

        const { container } = renderPage();

        await waitForHistory();

        const rows = container.querySelectorAll(
            ".history-item"
        );

        expect(rows).toHaveLength(3);

        expect(rows[0])
            .toHaveTextContent("example.png");

        expect(rows[1])
            .toHaveTextContent("report.pdf");

        expect(rows[2])
            .toHaveTextContent("expired.txt");
    });

    it("should display active and expired file statuses", async () => {
        renderPage();

        await waitForHistory();

        expect(
            within(
                getFileRow("example.png")
            ).getByText("Active")
        ).toBeInTheDocument();

        expect(
            within(
                getFileRow("expired.txt")
            ).getByText("Expired")
        ).toBeInTheDocument();
    });

    it("should display the exhausted download limit status", async () => {
        getUploadHistory.mockResolvedValue([
            createRecord({
                maxDownloads: 5,
                downloadCount: 5
            })
        ]);

        renderPage();

        await waitForHistory();

        expect(
            screen.getByText("Limit reached")
        ).toBeInTheDocument();

        expect(
            within(
                getStat("Active Files")
            ).getByText("0")
        ).toBeInTheDocument();
    });

    it("should display unlimited downloads", async () => {
        renderPage();

        await waitForHistory();

        expect(
            getFileRow("report.pdf")
        ).toHaveTextContent(
            "Downloads: 3 / Unlimited"
        );
    });

    it("should search files by name", async () => {
        renderPage();

        await waitForHistory();

        fireEvent.change(
            screen.getByRole("searchbox"),
            {
                target: {
                    value: "REPORT"
                }
            }
        );

        expect(
            screen.getByText("report.pdf")
        ).toBeInTheDocument();

        expect(
            screen.queryByText("example.png")
        ).not.toBeInTheDocument();

        expect(
            screen.queryByText("expired.txt")
        ).not.toBeInTheDocument();
    });

    it("should display a message when no search results match", async () => {
        renderPage();

        await waitForHistory();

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

    it("should copy a file share link", async () => {
        renderPage();

        await waitForHistory();

        const row = getFileRow("example.png");

        fireEvent.click(
            within(row).getByRole("button", {
                name: "Copy share link"
            })
        );

        await waitFor(() => {
            expect(writeText)
                .toHaveBeenCalledWith(
                    `${window.location.origin}/f/test123`
                );
        });

        expect(
            within(row).getByRole("button", {
                name: "Copy share link"
            }).querySelector("svg")
        ).toHaveClass("lucide-check");
    });

    it("should handle clipboard errors", async () => {
        writeText.mockRejectedValue(
            new Error("Clipboard unavailable")
        );

        renderPage();

        await waitForHistory();

        fireEvent.click(
            within(
                getFileRow("example.png")
            ).getByRole("button", {
                name: "Copy share link"
            })
        );

        expect(
            await screen.findByRole("alert")
        ).toHaveTextContent(
            "Unable to copy the link."
        );
    });

    it("should generate the correct file link", async () => {
        renderPage();

        await waitForHistory();

        const link = within(
            getFileRow("example.png")
        ).getByRole("link", {
            name: "Open file"
        });

        expect(link)
            .toHaveAttribute(
                "href",
                "/f/test123"
            );

        expect(link)
            .toHaveAttribute(
                "target",
                "_blank"
            );

        expect(link)
            .toHaveAttribute(
                "rel",
                "noopener noreferrer"
            );
    });

    it("should not delete a file when confirmation is cancelled", async () => {
        window.confirm.mockReturnValue(false);

        renderPage();

        await waitForHistory();

        fireEvent.click(
            within(
                getFileRow("example.png")
            ).getByRole("button", {
                name: "Delete file"
            })
        );

        expect(window.confirm)
            .toHaveBeenCalledTimes(1);

        expect(deleteFile)
            .not.toHaveBeenCalled();

        expect(
            screen.getByText("example.png")
        ).toBeInTheDocument();
    });

    it("should delete a file through the API and update statistics", async () => {
        renderPage();

        await waitForHistory();

        fireEvent.click(
            within(
                getFileRow("example.png")
            ).getByRole("button", {
                name: "Delete file"
            })
        );

        await waitFor(() => {
            expect(
                screen.queryByText("example.png")
            ).not.toBeInTheDocument();
        });

        expect(deleteFile)
            .toHaveBeenCalledWith("test123");

        expect(
            within(
                getStat("Total Files")
            ).getByText("2")
        ).toBeInTheDocument();

        expect(
            within(
                getStat("Active Files")
            ).getByText("1")
        ).toBeInTheDocument();

        expect(
            within(
                getStat("Total Downloads")
            ).getByText("4")
        ).toBeInTheDocument();
    });

    it("should disable delete buttons while deleting a file", async () => {
        let finishDelete;

        deleteFile.mockImplementation(
            () => new Promise((resolve) => {
                finishDelete = resolve;
            })
        );

        renderPage();

        await waitForHistory();

        fireEvent.click(
            within(
                getFileRow("example.png")
            ).getByRole("button", {
                name: "Delete file"
            })
        );

        const buttons = screen.getAllByRole(
            "button",
            { name: "Delete file" }
        );

        buttons.forEach((button) => {
            expect(button).toBeDisabled();
        });

        await act(async () => {
            finishDelete("");
        });

        expect(
            screen.queryByText("example.png")
        ).not.toBeInTheDocument();

        screen.getAllByRole(
            "button",
            { name: "Delete file" }
        ).forEach((button) => {
            expect(button).toBeEnabled();
        });
    });

    it("should handle forbidden deletion responses", async () => {
        deleteFile.mockRejectedValue({
            response: {
                status: 403
            }
        });

        renderPage();

        await waitForHistory();

        fireEvent.click(
            within(
                getFileRow("example.png")
            ).getByRole("button", {
                name: "Delete file"
            })
        );

        expect(
            await screen.findByRole("alert")
        ).toHaveTextContent(
            "You do not have permission."
        );

        expect(
            screen.getByText("example.png")
        ).toBeInTheDocument();

        expect(
            within(
                getFileRow("example.png")
            ).getByRole("button", {
                name: "Delete file"
            })
        ).toBeEnabled();
    });

    it("should handle network errors when loading history", async () => {
        getUploadHistory.mockRejectedValue(
            new Error("Network error")
        );

        renderPage();

        expect(
            await screen.findByRole("alert")
        ).toHaveTextContent(
            "Unable to connect to the server."
        );

        expect(
            screen.getByText(
                "Unable to load upload history"
            )
        ).toBeInTheDocument();

        expect(
            screen.queryByText(
                "No files uploaded yet"
            )
        ).not.toBeInTheDocument();
    });

    it("should handle server errors when loading history", async () => {
        getUploadHistory.mockRejectedValue({
            response: {
                status: 500
            }
        });

        renderPage();

        expect(
            await screen.findByRole("alert")
        ).toHaveTextContent(
            "Server error. Please try again later."
        );
    });

    it("should handle an invalid history response", async () => {
        getUploadHistory.mockResolvedValue({
            invalid: true
        });

        renderPage();

        expect(
            await screen.findByText(
                "Unable to load upload history"
            )
        ).toBeInTheDocument();
    });

    it("should update the file status when its expiration time passes", async () => {
        vi.useFakeTimers();

        vi.setSystemTime(
            new Date("2026-12-06T12:00:00Z")
        );

        getUploadHistory.mockResolvedValue([
            createRecord({
                expiresAt: new Date(
                    Date.now() + 2000
                ).toISOString()
            })
        ]);

        await act(async () => {
            renderPage();
        });

        expect(
            within(
                getFileRow("example.png")
            ).getByText("Active")
        ).toBeInTheDocument();

        act(() => {
            vi.advanceTimersByTime(3000);
        });

        expect(
            within(
                getFileRow("example.png")
            ).getByText("Expired")
        ).toBeInTheDocument();

        expect(
            within(
                getStat("Active Files")
            ).getByText("0")
        ).toBeInTheDocument();
    });

});