const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

function parsePagination(query = {}) {
    const rawPage = query.page ?? DEFAULT_PAGE;
    const rawLimit = query.limit ?? DEFAULT_LIMIT;

    if (!/^\d+$/.test(String(rawPage)) || !Number.isSafeInteger(Number(rawPage)) || Number(rawPage) < 1) {
        return { error: "page must be a positive integer" };
    }

    if (!/^\d+$/.test(String(rawLimit)) || !Number.isSafeInteger(Number(rawLimit)) || Number(rawLimit) < 1 || Number(rawLimit) > MAX_LIMIT) {
        return { error: `limit must be an integer between 1 and ${MAX_LIMIT}` };
    }

    const page = Number(rawPage);
    const limit = Number(rawLimit);

    return {
        page,
        limit,
        offset: (page - 1) * limit
    };
}

function buildPagination(page, limit, total) {
    return {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
    };
}

module.exports = { parsePagination, buildPagination };
