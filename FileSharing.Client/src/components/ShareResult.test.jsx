
// @vitest-environment jsdom

import {
    describe,
    it,
    expect,
    vi,
    afterEach
} from "vitest";

import {
    render,
    screen,
    fireEvent,
    cleanup
} from "@testing-library/react";

import "@testing-library/jest-dom/vitest";

import ShareResult from "./ShareResult";

const clipboardDescriptor =
    Object.getOwnPropertyDescriptor(
        navigator,
        "clipboard"
    );

afterEach(() => {
    cleanup();

    if (clipboardDescriptor) {
        Object.defineProperty(
            navigator,
            "clipboard",
            clipboardDescriptor
        );
    } else {
        Reflect.deleteProperty(navigator, "clipboard");
    }
});

describe("ShareResult Component", () => {

    const shareUrl =
        "http://localhost:5173/f/test123";

    function renderResult(overrides = {}) {
        const props = {
            file: new File(
                ["hello"],
                "example.txt",
                { type: "text/plain" }
            ),
            shareUrl,
            expiration: "24",
            downloadLimit: "10",
            autoCopied: false,
            onReset: vi.fn(),
            ...overrides
        };

        render(<ShareResult {...props} />);

        return props;
    }

    function mockClipboard(writeText) {
        Object.defineProperty(
            navigator,
            "clipboard",
            {
                configurable: true,
                value: { writeText }
            }
        );
    }

    it("should display the upload result", () => {
        renderResult();

        expect(
            screen.getByText("Upload Successful!")
        ).toBeInTheDocument();

        expect(
            screen.getByText("example.txt")
        ).toBeInTheDocument();

        expect(
            screen.getByText("5.00 Bytes")
        ).toBeInTheDocument();
    });

    it("should display the correct share link", () => {
        renderResult();

        const input = screen.getByLabelText(
            "Share Link"
        );

        expect(input).toHaveValue(shareUrl);

        expect(input).toHaveAttribute("readonly");
    });

    it("should display file settings", () => {
        renderResult();

        expect(
            screen.getByText("24 hours")
        ).toBeInTheDocument();

        expect(
            screen.getByText("10 downloads")
        ).toBeInTheDocument();
    });

    it("should display unlimited settings", () => {
        renderResult({
            expiration: "never",
            downloadLimit: "unlimited"
        });

        expect(
            screen.getByText("Never")
        ).toBeInTheDocument();

        expect(
            screen.getByText("Unlimited")
        ).toBeInTheDocument();
    });

    it("should display automatic copy status", () => {
        renderResult({
            autoCopied: true
        });

        expect(
            screen.getByRole("button", {
                name: "Copied!"
            })
        ).toBeInTheDocument();

        expect(
            screen.getByText(
                "Share link automatically copied to clipboard."
            )
        ).toBeInTheDocument();
    });

    it("should copy the link manually", async () => {
        const writeText = vi.fn()
            .mockResolvedValue(undefined);

        mockClipboard(writeText);

        renderResult();

        fireEvent.click(
            screen.getByRole("button", {
                name: "Copy Link"
            })
        );

        expect(writeText)
            .toHaveBeenCalledWith(shareUrl);

        expect(
            await screen.findByRole("button", {
                name: "Copied!"
            })
        ).toBeInTheDocument();

        expect(
            screen.getByText(
                "Share link copied to clipboard."
            )
        ).toBeInTheDocument();
    });

    it("should handle clipboard errors", async () => {
        const writeText = vi.fn()
            .mockRejectedValue(
                new Error("Clipboard unavailable")
            );

        mockClipboard(writeText);

        renderResult();

        fireEvent.click(
            screen.getByRole("button", {
                name: "Copy Link"
            })
        );

        expect(
            await screen.findByRole("alert")
        ).toHaveTextContent(
            "Unable to copy the link. Please copy it manually."
        );
    });

    it("should provide an open link", () => {
        renderResult();

        const link = screen.getByRole("link", {
            name: "Open Link"
        });

        expect(link).toHaveAttribute(
            "href",
            shareUrl
        );

        expect(link).toHaveAttribute(
            "target",
            "_blank"
        );
    });

    it("should reset the upload form", () => {
        const { onReset } = renderResult();

        fireEvent.click(
            screen.getByRole("button", {
                name: "Upload Another File"
            })
        );

        expect(onReset)
            .toHaveBeenCalledTimes(1);
    });

});
