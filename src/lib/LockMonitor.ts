/** 
 * Monitoring object passed to the callback function executed after acquiring the lock. 
 * 
 * This is shared between a lock invoked within a top-level and any nested locks.
 * Consequently, if a nested lock is interrupted for any reason, this can be detected by the parent lock.
 */
export interface Monitor {
  /** Whether the operation was cancelled. */
  cancelled: boolean;

  /** Short description of the reason for cancellation determined by FileLock. */
  reason?: string;

  /**
   * The object actually caught by the try-catch block. <br>
   * In many cases, it is an instance of an error class (or a subclass thereof).
   */
  cause?: unknown;

  /** Operation cancelled. */
  operation?: string;

  /** Monitor ID. */
  id?: string;
}
