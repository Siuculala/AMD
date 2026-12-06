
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
    cleanup
} from "@testing-library/react";

import { useParams } from "react-router-dom";

import "@testing-library/jest-dom/vitest";

import App from "./App";

vi.mock("./pages/UploadPage", () => ({
    default: function UploadPageStub() {
        return <h1>Upload Page</h1>;
    }
}));

vi.mock("./pages/HistoryPage", () => ({
    default: function HistoryPageStub() {
        return <h1>History Page</h1>;
    }
}));

vi.mock("./pages/DownloadPage", () => ({
    default: function DownloadPageStub() {
        const { code } = useParams();

        return (
            <h1>Download Page: {code}</h1>
        );
    }
}));

beforeEach(() => {
    window.history.replaceState({}, "", "/");
});

afterEach(() => {
    cleanup();
    window.history.replaceState({}, "", "/");
});

function renderApp(path = "/") {
    window.history.replaceState({}, "", path);

    return render(<App />);
}

describe("App Routing", () => {

    it("should render the upload page by default", () => {
        renderApp();

        expect(
            screen.getByRole("heading", {
                name: "Upload Page"
            })
        ).toBeInTheDocument();
    });

    it("should render the history page", () => {
        renderApp("/history");

        expect(
            screen.getByRole("heading", {
                name: "History Page"
            })
        ).toBeInTheDocument();
    });

    it("should render the download page with the correct code", () => {
        renderApp("/f/test123");

        expect(
            screen.getByRole("heading", {
                name: "Download Page: test123"
            })
        ).toBeInTheDocument();
    });

    it("should render a not found page", () => {
        renderApp("/invalid-route");

        expect(
            screen.getByRole("heading", {
                name: "Page not found"
            })
        ).toBeInTheDocument();
    });

    it("should navigate to history", () => {
        renderApp();

        fireEvent.click(
            screen.getByRole("link", {
                name: "History"
            })
        );

        expect(
            screen.getByRole("heading", {
                name: "History Page"
            })
        ).toBeInTheDocument();

        expect(window.location.pathname)
            .toBe("/history");

        expect(
            screen.getByRole("link", {
                name: "History"
            })
        ).toHaveAttribute(
            "aria-current",
            "page"
        );
    });

    it("should navigate back to upload", () => {
        renderApp("/history");

        fireEvent.click(
            screen.getByRole("link", {
                name: "Upload"
            })
        );

        expect(
            screen.getByRole("heading", {
                name: "Upload Page"
            })
        ).toBeInTheDocument();

        expect(window.location.pathname)
            .toBe("/");
    });

    it("should navigate home when clicking the brand", () => {
        renderApp("/history");

        fireEvent.click(
            screen.getByRole("link", {
                name: "FileShare"
            })
        );

        expect(
            screen.getByRole("heading", {
                name: "Upload Page"
            })
        ).toBeInTheDocument();

        expect(window.location.pathname)
            .toBe("/");
    });

    it("should display the application footer", () => {
        renderApp();

        expect(
            screen.getByRole("contentinfo")
        ).toHaveTextContent(
            "FileShare | AMD201 | Group 03"
        );
    });

});
