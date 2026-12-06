
// @vitest-environment jsdom

import { describe, it, expect, vi, afterEach } from "vitest";

import {
    render,
    screen,
    fireEvent,
    cleanup
} from "@testing-library/react";

import "@testing-library/jest-dom/vitest";

import FileSettings from "./FileSettings";

afterEach(cleanup);

describe("FileSettings Component", () => {

    function renderSettings() {
        const setExpiration = vi.fn();
        const setDownloadLimit = vi.fn();

        render(
            <FileSettings
                expiration="24"
                setExpiration={setExpiration}
                downloadLimit="10"
                setDownloadLimit={setDownloadLimit}
            />
        );

        return {
            setExpiration,
            setDownloadLimit
        };
    }

    it("should render the expiration selector", () => {
        renderSettings();

        expect(
            screen.getByLabelText("Expiration Time")
        ).toBeInTheDocument();
    });

    it("should render the download limit selector", () => {
        renderSettings();

        expect(
            screen.getByLabelText("Download Limit")
        ).toBeInTheDocument();
    });

    it("should display default expiration", () => {
        renderSettings();

        expect(
            screen.getByLabelText("Expiration Time")
        ).toHaveValue("24");
    });

    it("should display default download limit", () => {
        renderSettings();

        expect(
            screen.getByLabelText("Download Limit")
        ).toHaveValue("10");
    });

    it("should change expiration time", () => {
        const { setExpiration } = renderSettings();

        fireEvent.change(
            screen.getByLabelText("Expiration Time"),
            {
                target: {
                    value: "168"
                }
            }
        );

        expect(setExpiration)
            .toHaveBeenCalledWith("168");
    });

    it("should change download limit", () => {
        const { setDownloadLimit } = renderSettings();

        fireEvent.change(
            screen.getByLabelText("Download Limit"),
            {
                target: {
                    value: "5"
                }
            }
        );

        expect(setDownloadLimit)
            .toHaveBeenCalledWith("5");
    });

    it("should provide a never expiration option", () => {
        renderSettings();

        expect(
            screen.getByRole("option", {
                name: "Never"
            })
        ).toBeInTheDocument();
    });

    it("should provide unlimited downloads", () => {
        renderSettings();

        expect(
            screen.getByRole("option", {
                name: "Unlimited"
            })
        ).toBeInTheDocument();
    });

});
