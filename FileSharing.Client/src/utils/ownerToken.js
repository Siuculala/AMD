
const OWNER_TOKEN_KEY = "fileshare_owner_token";

export function getOwnerToken() {
    let token = localStorage.getItem(OWNER_TOKEN_KEY);

    if (!token) {
        token = crypto.randomUUID();

        localStorage.setItem(
            OWNER_TOKEN_KEY,
            token
        );
    }

    return token;
}