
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
    act
} from "@testing-library/react";

import "@testing-library/jest-dom/vitest";

import UploadPage from "./UploadPage";
import { uploadFile } from "../services/fileService";

vi.mock("../services/fileService", () => ({
    uploadFile: vi.fn()
}));

const originalClipboard =
    Object.getOwnPropertyDescriptor(
        navigator,
        "clipboard"
    );

const writeText = vi.fn();

beforeEach(() => {
    vi.resetAllMocks();

    uploadFile.mockResolvedValue({
        code: "test123"
    });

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

function selectFile(container) {
    const file = new File(
        ["Hello FileShare"],
        "example.txt",
        { type: "text/plain" }
    );

    fireEvent.change(
        container.querySelector('input[type="file"]'),
        {
            target: { files: [file] }
        }
    );

    return file;
}

function getUploadButton() {
    return screen.getByRole("button", {
        name: "Upload & Generate Link"
    });
}

describe("UploadPage API Integration", () => {

    it("should render the upload page", () => {
        render(<UploadPage />);

        expect(
            screen.getByText("Share files instantly.")
        ).toBeInTheDocument();

        expect(
            screen.getByRole("button", {
                name: "Choose File"
            })
        ).toBeInTheDocument();
    });

    it("should disable upload without a file", () => {
        render(<UploadPage />);

        expect(getUploadButton())
            .toBeDisabled();

        expect(uploadFile)
            .not.toHaveBeenCalled();
    });

    it("should enable upload after selecting a file", () => {
        const { container } = render(
            <UploadPage />
        );

        selectFile(container);

        expect(getUploadButton())
            .toBeEnabled();

        expect(
            screen.getByText("example.txt")
        ).toBeInTheDocument();
    });

    it("should upload using default settings", async () => {
        const { container } = render(
            <UploadPage />
        );

        const file = selectFile(container);

        fireEvent.click(getUploadButton());

        expect(
            await screen.findByText(
                "Upload Successful!"
            )
        ).toBeInTheDocument();

        expect(uploadFile)
            .toHaveBeenCalledWith(
                file,
                "24",
                "10",
                expect.any(Function)
            );
    });

    it("should upload using custom settings", async () => {
        const { container } = render(
            <UploadPage />
        );

        const file = selectFile(container);

        fireEvent.change(
            screen.getByLabelText("Expiration Time"),
            {
                target: { value: "168" }
            }
        );

        fireEvent.change(
            screen.getByLabelText("Download Limit"),
            {
                target: { value: "5" }
            }
        );

        fireEvent.click(getUploadButton());

        await screen.findByText(
            "Upload Successful!"
        );

        expect(uploadFile)
            .toHaveBeenCalledWith(
                file,
                "168",
                "5",
                expect.any(Function)
            );
    });

    it("should generate and automatically copy the server share link", async () => {
        const { container } = render(
            <UploadPage />
        );

        selectFile(container);

        fireEvent.click(getUploadButton());

        const expectedUrl =
            `${window.location.origin}/f/test123`;

        expect(
            await screen.findByLabelText("Share Link")
        ).toHaveValue(expectedUrl);

        expect(writeText)
            .toHaveBeenCalledWith(expectedUrl);

        expect(
            screen.getByRole("button", {
                name: "Copied!"
            })
        ).toBeInTheDocument();
    });

    it("should encode special characters in share codes", async () => {
        uploadFile.mockResolvedValue({
            code: "abc/123?"
        });

        const { container } = render(
            <UploadPage />
        );

        selectFile(container);

        fireEvent.click(getUploadButton());

        expect(
            await screen.findByLabelText("Share Link")
        ).toHaveValue(
            `${window.location.origin}/f/abc%2F123%3F`
        );
    });

    it("should succeed when clipboard copying fails", async () => {
        writeText.mockRejectedValue(
            new Error("Clipboard unavailable")
        );

        const { container } = render(
            <UploadPage />
        );

        selectFile(container);

        fireEvent.click(getUploadButton());

        expect(
            await screen.findByText(
                "Upload Successful!"
            )
        ).toBeInTheDocument();

        expect(
            screen.getByRole("button", {
                name: "Copy Link"
            })
        ).toBeInTheDocument();
    });

    it("should display an error when the server returns no share code", async () => {
        uploadFile.mockResolvedValue({});

        const { container } = render(
            <UploadPage />
        );

        selectFile(container);

        fireEvent.click(getUploadButton());

        expect(
            await screen.findByRole("alert")
        ).toHaveTextContent(
            "The server did not return a valid share code."
        );

        expect(getUploadButton())
            .toBeEnabled();

        expect(writeText)
            .not.toHaveBeenCalled();
    });

    it("should handle network errors", async () => {
        uploadFile.mockRejectedValue(
            new Error("Network error")
        );

        const { container } = render(
            <UploadPage />
        );

        selectFile(container);

        fireEvent.click(getUploadButton());

        expect(
            await screen.findByRole("alert")
        ).toHaveTextContent(
            "Unable to connect to the server."
        );

        expect(getUploadButton())
            .toBeEnabled();
    });

    it("should handle server file size errors", async () => {
        uploadFile.mockRejectedValue({
            response: {
                status: 413
            }
        });

        const { container } = render(
            <UploadPage />
        );

        selectFile(container);

        fireEvent.click(getUploadButton());

        expect(
            await screen.findByRole("alert")
        ).toHaveTextContent(
            "File size must not exceed 10 MB."
        );
    });

    it("should display real upload progress", async () => {
        let finishUpload;
        let progressCallback;

        uploadFile.mockImplementation(
            (file, expiration, limit, onProgress) => {
                progressCallback = onProgress;

                return new Promise((resolve) => {
                    finishUpload = resolve;
                });
            }
        );

        const { container } = render(
            <UploadPage />
        );

        selectFile(container);

        fireEvent.click(getUploadButton());

        expect(
            screen.getByRole("progressbar")
        ).toBeInTheDocument();

        expect(
            screen.getByRole("progressbar")
        ).not.toHaveAttribute("value");

        expect(
            screen.getByText("Uploading file...")
        ).toBeInTheDocument();

        expect(
            screen.getByRole("button", {
                name: "Processing..."
            })
        ).toBeDisabled();

        act(() => {
            progressCallback(50);
        });

        expect(
            screen.getByRole("progressbar")
        ).toHaveAttribute("value", "50");

        expect(
            screen.getByText("50%")
        ).toBeInTheDocument();

        act(() => {
            progressCallback(100);
        });

        expect(
            screen.getByRole("progressbar")
        ).toHaveAttribute("value", "100");

        expect(
            screen.getByText("100%")
        ).toBeInTheDocument();

        expect(
            screen.getByText(
                "Processing file on server..."
            )
        ).toBeInTheDocument();

        expect(
            screen.getByText(
                "Processing your file..."
            )
        ).toBeInTheDocument();

        await act(async () => {
            finishUpload({
                code: "test123"
            });
        });

        await waitFor(() => {
            expect(
                screen.getByText("Upload Successful!")
            ).toBeInTheDocument();
        });

        expect(
            screen.queryByRole("progressbar")
        ).not.toBeInTheDocument();
    });

    it("should reset the form after uploading", async () => {
        const { container } = render(
            <UploadPage />
        );

        selectFile(container);

        fireEvent.change(
            screen.getByLabelText("Expiration Time"),
            {
                target: { value: "168" }
            }
        );

        fireEvent.click(getUploadButton());

        await screen.findByText(
            "Upload Successful!"
        );

        fireEvent.click(
            screen.getByRole("button", {
                name: "Upload Another File"
            })
        );

        expect(getUploadButton())
            .toBeDisabled();

        expect(
            screen.getByLabelText("Expiration Time")
        ).toHaveValue("24");

        expect(
            screen.getByLabelText("Download Limit")
        ).toHaveValue("10");

        expect(
            screen.queryByText("example.txt")
        ).not.toBeInTheDocument();
    });

    it("should display server errors", async () => {
        uploadFile.mockRejectedValue({
            response: {
                status: 500
            }
        });

        const { container } = render(
            <UploadPage />
        );

        selectFile(container);

        fireEvent.click(getUploadButton());

        expect(
            await screen.findByRole("alert")
        ).toHaveTextContent(
            "Server error. Please try again later."
        );
    });

});