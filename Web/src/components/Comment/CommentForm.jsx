import { useRef, useState } from 'react';

function CommentForm({
  placeholder,
  submitLabel,
  onSubmit,
  onCancel,
  isBusy = false,
  isSubmitting = false,
  error = '',
}) {
  const [content, setContent] = useState('');
  const inputRef = useRef(null);

  function handleFormClick(event) {
    if (event.target.closest('button')) return;

    const input = inputRef.current;
    if (!input) return;
    input.focus();
    const cursorPosition = input.value.length;
    input.setSelectionRange(cursorPosition, cursorPosition);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const trimmedContent = content.trim();
    if (!trimmedContent || isBusy) return;

    const wasCreated = await onSubmit(trimmedContent);
    if (wasCreated) setContent('');
  }

  return (
    <form
      className={`comment-form${onCancel ? ' comment-form-reply' : ''}`}
      onSubmit={handleSubmit}
      onClick={handleFormClick}
    >
      <div className="comment-form-label">
        <input
          ref={inputRef}
          className="comment-form-textarea"
          type="text"
          aria-label={placeholder}
          value={content}
          onChange={(event) => setContent(event.target.value)}
          placeholder={placeholder}
          required
          disabled={isBusy}
        />
      </div>
      {error && <p className="comment-form-error" role="alert">{error}</p>}
      <div className="comment-form-actions">
        {onCancel && (
          <button
            className="comment-form-cancel"
            type="button"
            onClick={onCancel}
            disabled={isBusy}
          >
            Cancel
          </button>
        )}
        <button
          className="comment-form-submit"
          type="submit"
          disabled={isBusy || !content.trim()}
        >
          {isSubmitting ? 'Posting…' : submitLabel}
        </button>
      </div>
    </form>
  );
}

export default CommentForm;
