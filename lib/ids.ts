export const ID_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;

export class InvalidIdError extends Error {
  readonly id: string;

  constructor(id: string) {
    super(
      `Invalid ID "${id}": must match ${ID_REGEX.source}`
    );
    this.name = "InvalidIdError";
    this.id = id;
  }
}

export function isValidId(id: string): boolean {
  return ID_REGEX.test(id);
}

export function assertValidId(id: string): string {
  if (!isValidId(id)) {
    throw new InvalidIdError(id);
  }
  return id;
}
