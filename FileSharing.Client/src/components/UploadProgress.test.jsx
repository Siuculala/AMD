
// @vitest-environment jsdom

import {
    describe,
    it,
    expect,
    afterEach
} from "vitest";

import {
    render,
    screen,
    cleanup
} from "@testing-library/react";

import "@testing-library/jest-dom/vitest";

import UploadProgress from "./UploadProgress";

afterEach(cleanup);

describe("UploadProgress Component", () => {

    it("should render indeterminate progress", () => {
        render(<UploadProgress />);

        const progress = screen.getByRole(
            "progressbar"
        );

        expect(progress).toBeInTheDocument();

        expect(progress)
            .not.toHaveAttribute("value");

        expect(
            screen.getByText("Uploading file...")
        ).toBeInTheDocument();
    });

    it("should display a custom label", () => {
        render(
            <UploadProgress
                label="Saving file locally..."
            />
        );

        expect(
            screen.getByText(
                "Saving file locally..."
            )
        ).toBeInTheDocument();
    });

    it("should display upload percentage", () => {
        render(
            <UploadProgress progress={45} />
        );

        expect(
            screen.getByText("45%")
        ).toBeInTheDocument();

        expect(
            screen.getByRole("progressbar")
        ).toHaveAttribute("value", "45");
    });

    it("should round decimal percentages", () => {
        render(
            <UploadProgress progress={65.7} />
        );

        expect(
            screen.getByText("66%")
        ).toBeInTheDocument();
    });

    it("should limit progress to 100 percent", () => {
        render(
            <UploadProgress progress={150} />
        );

        expect(
            screen.getByText("100%")
        ).toBeInTheDocument();
    });

    it("should prevent negative progress", () => {
        render(
            <UploadProgress progress={-20} />
        );

        expect(
            screen.getByText("0%")
        ).toBeInTheDocument();
    });

    it("should display processing status at 100 percent", () => {
        render(
            <UploadProgress progress={100} />
        );

        expect(
            screen.getByText(
                "Processing your file..."
            )
        ).toBeInTheDocument();
    });

});
