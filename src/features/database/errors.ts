export class DataValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DataValidationError";
  }
}

export class DuplicateSourceError extends Error {
  constructor() {
    super("Nguồn có cùng nền tảng và ID đã tồn tại.");
    this.name = "DuplicateSourceError";
  }
}

export class DuplicateRecordError extends Error {
  constructor(public readonly existingRecordId: string) {
    super("Bản ghi này đã có trong kho dữ liệu.");
    this.name = "DuplicateRecordError";
  }
}

export function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}
