
// @vitest-environment jsdom

import {
    describe,
    it,
    expect,
    vi,
    beforeEach,
    afterEach
} from "vitest";

import { getOwnerToken } from "./ownerToken";

const STORAGE_KEY = "fileshare_owner_token";

beforeEach(() => {
    localStorage.clear();
});

afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
});

describe("Owner Token Management", () => {

    it("should generate a token when none exists", () => {
        const token = getOwnerToken();

        expect(typeof token).toBe("string");
        expect(token.length).toBeGreaterThan(0);
    });

    it("should generate a valid UUID", () => {
        const token = getOwnerToken();

        expect(token).toMatch(
            /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
        );
    });

    it("should save the generated token in localStorage", () => {
        const token = getOwnerToken();

        expect(
            localStorage.getItem(STORAGE_KEY)
        ).toBe(token);
    });

    it("should reuse the existing token", () => {
        const firstToken = getOwnerToken();
        const secondToken = getOwnerToken();

        expect(secondToken).toBe(firstToken);
    });

    it("should preserve a previously stored token", () => {
        const existingToken =
            "12345678-1234-4234-8234-123456789abc";

        localStorage.setItem(
            STORAGE_KEY,
            existingToken
        );

        expect(getOwnerToken())
            .toBe(existingToken);
    });

    it("should generate a new token after storage is cleared", () => {
        const firstToken = getOwnerToken();

        localStorage.clear();

        const secondToken = getOwnerToken();

        expect(secondToken)
            .not.toBe(firstToken);

        expect(
            localStorage.getItem(STORAGE_KEY)
        ).toBe(secondToken);
    });

    it("should replace an empty stored token", () => {
        localStorage.setItem(
            STORAGE_KEY,
            ""
        );

        const token = getOwnerToken();

        expect(token.length)
            .toBeGreaterThan(0);

        expect(
            localStorage.getItem(STORAGE_KEY)
        ).toBe(token);
    });

    it("should not generate another UUID when a token exists", () => {
        const token = getOwnerToken();

        const randomUUID = vi.spyOn(
            crypto,
            "randomUUID"
        );

        expect(getOwnerToken()).toBe(token);

        expect(randomUUID)
            .not.toHaveBeenCalled();
    });

});