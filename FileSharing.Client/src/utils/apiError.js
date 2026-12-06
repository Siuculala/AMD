
export function getApiErrorMessage(error) {
    if (error?.code === "ECONNABORTED") {
        return "Request timed out. Please try again.";
    }

    if (!error?.response) {
        return "Unable to connect to the server.";
    }

    const status = error.response.status;

    switch (status) {
        case 400:
            return "Invalid request. Please check your input.";

        case 401:
            return "Authentication is required.";

        case 403:
            return "You do not have permission.";

        case 404:
            return "This file does not exist.";

        case 410:
            return "This file is no longer available.";

        case 413:
            return "File size must not exceed 10 MB.";

        case 415:
            return "Unsupported file type.";

        case 429:
            return "Too many requests. Please try again later.";

        case 500:
        case 502:
        case 503:
        case 504:
            return "Server error. Please try again later.";

        default:
            return "Something went wrong. Please try again.";
    }
}
