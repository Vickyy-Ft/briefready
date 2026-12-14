/** The longest single request accepted in one pass. */
export const MAX_REQUEST_LENGTH = 6_000;

/**
 * Pasted replies can contain every answer from a client link: 12 answers of
 * 600 characters plus the header and numbering. Keep that whole reply
 * importable instead of rejecting a valid portal submission.
 */
export const MAX_REPLY_LENGTH = 8_000;
