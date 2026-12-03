import './Pagination.css';

function getPageItems(currentPage, totalPages) {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  const pages = new Set([1, totalPages]);
  for (
    let page = Math.max(2, currentPage - 1);
    page <= Math.min(totalPages - 1, currentPage + 1);
    page += 1
  ) {
    pages.add(page);
  }

  const items = [];
  let previousPage = 0;
  for (const page of [...pages].sort((first, second) => first - second)) {
    if (page - previousPage === 2) items.push(previousPage + 1);
    else if (page - previousPage > 2) items.push(`gap-${page}`);
    items.push(page);
    previousPage = page;
  }
  return items;
}

function Pagination({ page, pageSize, total, onPageChange, onPageSizeChange, pageSizeOptions = [10, 20, 30] }) {
  if (total <= pageSize) return null;

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(page, 1), totalPages);

  return (
    <nav className="pagination" aria-label="Pagination">
      <div className="pagination-navigation">
        <div className="pagination-pages">
          <button
            type="button"
            aria-label="Previous page"
            disabled={safePage <= 1}
            onClick={() => onPageChange(safePage - 1)}
          >
            ‹
          </button>
          {getPageItems(safePage, totalPages).map((item) => (
            typeof item === 'number' ? (
              <button
                key={item}
                type="button"
                className={safePage === item ? 'is-current' : ''}
                aria-label={`Page ${item}`}
                aria-current={safePage === item ? 'page' : undefined}
                onClick={() => onPageChange(item)}
              >
                {item}
              </button>
            ) : (
              <span className="pagination-ellipsis" key={item}>…</span>
            )
          ))}
          <button
            type="button"
            aria-label="Next page"
            disabled={safePage >= totalPages}
            onClick={() => onPageChange(safePage + 1)}
          >
            ›
          </button>
        </div>
        <span className="pagination-page-count">Page {safePage} of {totalPages}</span>
      </div>
      {onPageSizeChange && <label className="pagination-size">
        <span>Per page</span>
        <select
          aria-label="Items per page"
          value={pageSize}
          onChange={(event) => onPageSizeChange(Number(event.target.value))}
        >
          {pageSizeOptions.includes(pageSize) ? pageSizeOptions.map((size) => <option key={size} value={size}>{size}</option>) : <><option value={pageSize}>{pageSize}</option>{pageSizeOptions.map((size) => <option key={size} value={size}>{size}</option>)}</>}
        </select>
      </label>}
    </nav>
  );
}

export default Pagination;
