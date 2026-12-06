
import { describe, it, expect } from "vitest";

import { getApiErrorMessage } from "./apiError";

describe("API Error Handling", () => {

    it("should handle request timeout", () => {
        expect(
            getApiErrorMessage({
                code: "ECONNABORTED"
            })
        ).toBe(
            "Request timed out. Please try again."
        );
    });

    it("should handle network errors", () => {
        expect(
            getApiErrorMessage({})
        ).toBe(
            "Unable to connect to the server."
        );
    });

    it.each([
        [400, "Invalid request. Please check your input."],
        [401, "Authentication is required."],
        [403, "You do not have permission."],
        [404, "This file does not exist."],
        [410, "This file is no longer available."],
        [413, "File size must not exceed 10 MB."],
        [415, "Unsupported file type."],
        [429, "Too many requests. Please try again later."],
        [500, "Server error. Please try again later."],
        [502, "Server error. Please try again later."],
        [503, "Server error. Please try again later."],
        [504, "Server error. Please try again later."]
    ])(
        "should handle HTTP status %i",
        (status, message) => {
            const error = {
                response: {
                    status
                }
            };

            expect(
                getApiErrorMessage(error)
            ).toBe(message);
        }
    );

    it("should handle unknown HTTP status", () => {
        expect(
            getApiErrorMessage({
                response: {
                    status: 418
                }
            })
        ).toBe(
            "Something went wrong. Please try again."
        );
    });

});
