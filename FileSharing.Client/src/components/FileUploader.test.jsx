
// @vitest-environment jsdom

import { describe, it, expect, vi, afterEach } from "vitest";

import {
    render,
    screen,
    fireEvent,
    cleanup
} from "@testing-library/react";

import "@testing-library/jest-dom/vitest";

import FileUploader from "./FileUploader";

afterEach(cleanup);

describe("FileUploader Component", () => {

    it("should render the upload interface", () => {
        render(
            <FileUploader
                file={null}
                onFileChange={vi.fn()}
            />
        );

        expect(
            screen.getByText("Drag & drop your file here")
        ).toBeInTheDocument();

        expect(
            screen.getByRole("button", {
                name: "Choose File"
            })
        ).toBeInTheDocument();
    });

    it("should accept a valid file", () => {
        const onFileChange = vi.fn();

        const { container } = render(
            <FileUploader
                file={null}
                onFileChange={onFileChange}
            />
        );

        const file = new File(
            ["test content"],
            "test.txt",
            { type: "text/plain" }
        );

        const input = container.querySelector(
            'input[type="file"]'
        );

        fireEvent.change(input, {
            target: {
                files: [file]
            }
        });

        expect(onFileChange)
            .toHaveBeenCalledWith(file);
    });

    it("should display the selected file", () => {
        const file = new File(
            ["hello"],
            "example.txt",
            { type: "text/plain" }
        );

        render(
            <FileUploader
                file={file}
                onFileChange={vi.fn()}
            />
        );

        expect(
            screen.getByText("example.txt")
        ).toBeInTheDocument();
    });

    it("should remove a selected file", () => {
        const onFileChange = vi.fn();

        const file = new File(
            ["hello"],
            "example.txt"
        );

        render(
            <FileUploader
                file={file}
                onFileChange={onFileChange}
            />
        );

        fireEvent.click(
            screen.getByRole("button", {
                name: "Remove selected file"
            })
        );

        expect(onFileChange)
            .toHaveBeenCalledWith(null);
    });

    it("should reject files larger than 10 MB", () => {
        const onFileChange = vi.fn();

        const { container } = render(
            <FileUploader
                file={null}
                onFileChange={onFileChange}
            />
        );

        const file = new File(
            [new Uint8Array(11 * 1024 * 1024)],
            "large.zip"
        );

        fireEvent.change(
            container.querySelector('input[type="file"]'),
            {
                target: {
                    files: [file]
                }
            }
        );

        expect(
            screen.getByRole("alert")
        ).toHaveTextContent(
            "File size must not exceed 10 MB."
        );

        expect(onFileChange)
            .toHaveBeenCalledWith(null);
    });

    it("should reject multiple dropped files", () => {
        const onFileChange = vi.fn();

        const { container } = render(
            <FileUploader
                file={null}
                onFileChange={onFileChange}
            />
        );

        const first = new File(
            ["first"],
            "first.txt"
        );

        const second = new File(
            ["second"],
            "second.txt"
        );

        fireEvent.drop(
            container.querySelector(".drop-zone"),
            {
                dataTransfer: {
                    files: [first, second]
                }
            }
        );

        expect(
            screen.getByRole("alert")
        ).toHaveTextContent(
            "Please select only one file."
        );

        expect(onFileChange)
            .toHaveBeenCalledWith(null);
    });

    it("should dismiss an error message", () => {
        const { container } = render(
            <FileUploader
                file={null}
                onFileChange={vi.fn()}
            />
        );

        const file = new File(
            [],
            "empty.txt"
        );

        fireEvent.change(
            container.querySelector('input[type="file"]'),
            {
                target: {
                    files: [file]
                }
            }
        );

        expect(
            screen.getByRole("alert")
        ).toBeInTheDocument();

        fireEvent.click(
            screen.getByRole("button", {
                name: "Dismiss error"
            })
        );

        expect(
            screen.queryByRole("alert")
        ).not.toBeInTheDocument();
    });

});
