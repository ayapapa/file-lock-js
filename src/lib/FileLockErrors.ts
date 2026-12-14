import { LockError, LockAcquisitionTimeout, DeadlockDetected, InvalidOptions, TTLExceeded, type LockErrorCode, type LockErrorProps } from './LockBaseErrors.ts';

/** Error codes for FileLock */
export type FileLockErrorCode = LockErrorCode | 'FileLockError' | 'LockInitializing' | 'FileIoError' | 'HistoryError' | 'LockDirectoryStatError' | 'LockDirectoryCreateError' | 'LockCompromised';

/**
 * Basic lock handling error. 
 */
export class FileLockError extends LockError<FileLockErrorCode> {
  /**
   * Constructor.
   * @param msg     - Error message.
   * @param params  - Parameters.
   * @param params.code   - Error code.
   * @param params.props  - Additional properties. 
   */
  constructor(msg: string, params?: {code: FileLockErrorCode, props?: LockErrorProps }) {
    const p = { ...params };
    // Avoided using `if` statements to ensure code coverage.
    p.code == null && (p.code = 'FileLockError');
    super(msg, p);
  }

  /**
   * @internal
   * @param key     - The `lock key` for which the lock acquisition failed.
   * @param causes  - The list of causes for the error.
   * @param msg     - Error message.
   * @returns `FileLockError` instance.
   */
  public static lockFailedDueToIO( key: string, causes: unknown[], msg = "Failed to acquire the lock due to a file I/O error.") {
    return new FileLockError(msg, { code: 'FileIoError', props: { key, causes } });
  }

  /**
   * @internal
   * Create a history file analysis error instance.
   * @param history - Path to the history file. 
   * @param causes  -The parsing error that caused the issue.
   * @returns An instance of FileLockError.
   */
  public static historyPasingFailed(history: string, causes: unknown[]): FileLockError {
    return new FileLockError("Failed to parse the history file.", { code: 'HistoryError', props: { history, causes } });
  }

 /**
  * Create a lock acquisition errors caused by history file analysis errors.
   * @param history  Path to the history file. 
   * @param causes    The parsing error that caused the issue.
   * @returns An instance of FileLockError.
  */
  public static lockFailedDueToHistory(history: string, causes: unknown[]): FileLockError {
    return new FileLockError("Failed to acquire the lock due to history parsing failure.", { code: 'HistoryError', props: { history, causes } });
  }

};

/** 
 * Lock directory access error.
 */
class LockDirectoryAccessFailed extends FileLockError {
  /**
   * Constructor.
   * @param reason    - fs's error message.
   * @param operation - Operation on the `lock directory`.
   * @param code    - Error code string.
   * @param params  - Parameters.
   * @param params.path   - `lock directory` path.
   * @param params.props  -  Additional properties. 
   */
  protected constructor(reason: string | null, operation: string, code: FileLockErrorCode, params?: {path?: string, props?: LockErrorProps }) {
    const path = params?.path;
    const props = { ...params?.props };
    if (path != null) props.path = path;
    if (reason != null) props.reason = reason;
    super(`Failed to ${operation} the ${"`lock directory`"}${path ? '('+path+')' : ""}.`, { code , props });
  }
}

/**
 * Failed to check the status of the `lock directory`.
 */
export class LockDirectoryStatFailed extends LockDirectoryAccessFailed {
  /**
   * Constructor.
   * @param reason  - fs’s error messages, etc.
   * @param params  - Parameters.
   * @param params.path   - `lock directory` path.
   * @param params.props  -  Additional properties. 
   */
  constructor(reason: string | null, params?: {path?: string, props?: LockErrorProps }) {
    super(reason, 'check the status of', 'LockDirectoryStatError', params);
  }
}

/**
 * Failed to create the `lock directory`.
 */
export class LockDirectoryCreationFailed extends LockDirectoryAccessFailed {
  /**
   * Constructor.
   * @param reason  - fs’s error messages, etc.
   * @param params  - Parameters.
   * @param params.path   - `lock directory` path.
   * @param params.props  -  Additional properties. 
   */
  constructor(reason: string | null, params?: {path?: string, props?: LockErrorProps }) {
    super(reason, 'create', 'LockDirectoryCreateError', params);
  }
}

/** 
 * Lock compromised error. 
 */
export class LockCompromised extends FileLockError {
  /**
   * Constructor.
   * @param reason  - Reason for the error.
   * @param params  - Parameters.
   * @param params.key    - `lock key`.
   * @param params.props  -  Additional properties. 
   */
  constructor(reason: string | null, params?: { key: string, props?: LockErrorProps }) {
    const key: string | null = params?.key ?? null;
    const props = { ...params?.props };
    if (params?.key) props.key = key;
    if (reason) props.reason = reason;
    super(
      `The lock was compromised during the locking process.`,
      {code: `LockCompromised`, props }
    );
  }
}

export { LockAcquisitionTimeout, DeadlockDetected, InvalidOptions, LockError , TTLExceeded };
