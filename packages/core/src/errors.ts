/**
 * Root of every intentional error raised by ContextGuard.
 * Raise deep (domain), catch only at the boundary (local server / Forge handler).
 */
export class AppError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly statusCode: number,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

/** A page is labelled as an ADR but ContextGuard cannot read a contract from it. */
export class InvalidAdrContractError extends AppError {
  constructor(message: string) {
    super(message, "INVALID_ADR_CONTRACT", 422);
  }
}

/** A person or an agent sent something ContextGuard cannot work with. */
export class InvalidInputError extends AppError {
  constructor(message: string) {
    super(message, "INVALID_INPUT", 422);
  }
}

/** The caller asked for something that does not exist, or that they may not see. */
export class NotFoundError extends AppError {
  constructor(message: string) {
    super(message, "NOT_FOUND", 404);
  }
}

/** Jira, Confluence, GitHub or Bitbucket did not answer the way ContextGuard needs. */
export class SourceUnavailableError extends AppError {
  constructor(
    message: string,
    readonly sourceStatus: number | null = null,
  ) {
    super(message, "SOURCE_UNAVAILABLE", 502);
  }
}
