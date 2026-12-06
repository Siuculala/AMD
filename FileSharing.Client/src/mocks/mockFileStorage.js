
const DB_NAME = "FileShareDB";
const STORE_NAME = "files";
const DB_VERSION = 1;

function openDatabase() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(
            DB_NAME,
            DB_VERSION
        );

        request.onupgradeneeded = () => {
            const db = request.result;

            if (!db.objectStoreNames.contains(STORE_NAME)) {
                db.createObjectStore(STORE_NAME, {
                    keyPath: "code"
                });
            }
        };

        request.onsuccess = () => {
            resolve(request.result);
        };

        request.onerror = () => {
            reject(request.error);
        };
    });
}

export async function saveMockFile(
    file,
    expiration,
    downloadLimit
) {
    const code = crypto.randomUUID()
        .replace(/-/g, "")
        .slice(0, 12);

    const createdAt = Date.now();

    const expiresAt =
        expiration === "never"
            ? null
            : createdAt +
            Number(expiration) * 60 * 60 * 1000;

    const record = {
        code,
        file,
        fileName: file.name,
        fileSize: file.size,
        fileType: file.type,
        createdAt,
        expiresAt,
        expiration,
        maxDownloads:
            downloadLimit === "unlimited"
                ? null
                : Number(downloadLimit),
        downloadCount: 0
    };

    const db = await openDatabase();

    try {
        await new Promise((resolve, reject) => {
            const transaction = db.transaction(
                STORE_NAME,
                "readwrite"
            );

            transaction
                .objectStore(STORE_NAME)
                .add(record);

            transaction.oncomplete = () => resolve();

            transaction.onerror = () => {
                reject(transaction.error);
            };

            transaction.onabort = () => {
                reject(transaction.error);
            };
        });

        return record;
    } finally {
        db.close();
    }
}

export async function getMockFile(code) {
    const db = await openDatabase();

    try {
        return await new Promise((resolve, reject) => {
            const transaction = db.transaction(
                STORE_NAME,
                "readonly"
            );

            const request = transaction
                .objectStore(STORE_NAME)
                .get(code);

            request.onsuccess = () => {
                resolve(request.result || null);
            };

            request.onerror = () => {
                reject(request.error);
            };
        });
    } finally {
        db.close();
    }
}

export async function consumeMockDownload(code) {
    const db = await openDatabase();

    try {
        return await new Promise((resolve, reject) => {
            const transaction = db.transaction(
                STORE_NAME,
                "readwrite"
            );

            const store = transaction.objectStore(
                STORE_NAME
            );

            const request = store.get(code);

            let result = null;

            request.onsuccess = () => {
                const record = request.result;

                if (!record) {
                    result = { status: "missing" };
                    return;
                }

                if (
                    record.expiresAt !== null &&
                    Date.now() >= record.expiresAt
                ) {
                    result = { status: "expired" };
                    return;
                }

                if (
                    record.maxDownloads !== null &&
                    record.downloadCount >= record.maxDownloads
                ) {
                    result = { status: "limit" };
                    return;
                }

                record.downloadCount += 1;

                store.put(record);

                result = {
                    status: "available",
                    record
                };
            };

            transaction.oncomplete = () => {
                resolve(result);
            };

            transaction.onerror = () => {
                reject(transaction.error);
            };

            transaction.onabort = () => {
                reject(transaction.error);
            };
        });
    } finally {
        db.close();
    }
}

export async function getAllMockFiles() {
    const db = await openDatabase();

    try {
        return await new Promise((resolve, reject) => {
            const transaction = db.transaction(
                STORE_NAME,
                "readonly"
            );

            const request = transaction
                .objectStore(STORE_NAME)
                .getAll();

            request.onsuccess = () => {
                const records = request.result;

                records.sort(
                    (a, b) => b.createdAt - a.createdAt
                );

                resolve(records);
            };

            request.onerror = () => {
                reject(request.error);
            };
        });
    } finally {
        db.close();
    }
}

export async function deleteMockFile(code) {
    const db = await openDatabase();

    try {
        await new Promise((resolve, reject) => {
            const transaction = db.transaction(
                STORE_NAME,
                "readwrite"
            );

            transaction
                .objectStore(STORE_NAME)
                .delete(code);

            transaction.oncomplete = () => {
                resolve();
            };

            transaction.onerror = () => {
                reject(transaction.error);
            };

            transaction.onabort = () => {
                reject(transaction.error);
            };
        });
    } finally {
        db.close();
    }
}
