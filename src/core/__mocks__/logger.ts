export class Logger {
  getTime(): number {
    return 0;
  }

  debug(): void {}

  static create(): void {}

  static destroy(): void {}

  static getInstance(): Logger {
    return logger;
  }

  info(): void {}

  error(): void {}
}

export const logger = new Logger();
