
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

import "@testing-library/jest-dom/vitest";

import UploadPage from "./UploadPage";
import { saveMockFile } from "../mocks/mockFileStorage";

vi.mock("../mocks/mockFileStorage", () => ({
    saveMockFile: vi.fn()
}));

const originalClipboard =
    Object.getOwnPropertyDescriptor(
        navigator,
        "clipboard"
    );

const writeText = vi.fn();

beforeEach(() => {
    vi.resetAllMocks();

    saveMockFile.mockResolvedValue({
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

describe("UploadPage", () => {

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

        expect(getUploadButton()).toBeDisabled();
    });

    it("should enable upload after selecting a file", () => {
        const { container } = render(
            <UploadPage />
        );

        selectFile(container);

        expect(getUploadButton()).toBeEnabled();

        expect(
            screen.getByText("example.txt")
        ).toBeInTheDocument();
    });

    it("should upload with default settings", async () => {
        const { container } = render(
            <UploadPage />
        );

        const file = selectFile(container);

        fireEvent.click(getUploadButton());

        expect(
            await screen.findByText("Upload Successful!")
        ).toBeInTheDocument();

        expect(saveMockFile).toHaveBeenCalledWith(
            file,
            "24",
            "10"
        );
    });

    it("should upload with custom settings", async () => {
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

        expect(
            await screen.findByText("Upload Successful!")
        ).toBeInTheDocument();

        expect(saveMockFile).toHaveBeenCalledWith(
            file,
            "168",
            "5"
        );
    });

    it("should generate and automatically copy the share link", async () => {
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

        expect(writeText).toHaveBeenCalledWith(
            expectedUrl
        );

        expect(
            screen.getByRole("button", {
                name: "Copied!"
            })
        ).toBeInTheDocument();
    });

    it("should still succeed when clipboard copying fails", async () => {
        writeText.mockRejectedValue(
            new Error("Clipboard unavailable")
        );

        const { container } = render(
            <UploadPage />
        );

        selectFile(container);

        fireEvent.click(getUploadButton());

        expect(
            await screen.findByText("Upload Successful!")
        ).toBeInTheDocument();

        expect(
            screen.getByRole("button", {
                name: "Copy Link"
            })
        ).toBeInTheDocument();
    });

    it("should display an error when storage fails", async () => {
        saveMockFile.mockRejectedValue(
            new Error("Storage failed")
        );

        vi.spyOn(console, "error")
            .mockImplementation(() => { });

        const { container } = render(
            <UploadPage />
        );

        selectFile(container);

        fireEvent.click(getUploadButton());

        expect(
            await screen.findByRole("alert")
        ).toHaveTextContent(
            "Unable to upload the file. Please try again."
        );

        expect(getUploadButton()).toBeEnabled();
    });

    it("should display progress while saving", async () => {
        let finishUpload;

        saveMockFile.mockImplementation(
            () => new Promise((resolve) => {
                finishUpload = resolve;
            })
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
            screen.getByText("Saving file locally...")
        ).toBeInTheDocument();

        expect(
            screen.getByRole("button", {
                name: "Processing..."
            })
        ).toBeDisabled();

        finishUpload({ code: "test123" });

        await waitFor(() => {
            expect(
                screen.getByText("Upload Successful!")
            ).toBeInTheDocument();
        });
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

        await screen.findByText("Upload Successful!");

        fireEvent.click(
            screen.getByRole("button", {
                name: "Upload Another File"
            })
        );

        expect(getUploadButton()).toBeDisabled();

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

});
