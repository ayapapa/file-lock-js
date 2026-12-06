import { type Monitor } from './LockMonitor.ts';

/** 
 * Basic status information. <br>
 * It is the definition of the lock processing status to be maintained for each lock request. 
 * Internally, it is used during lock processing as part of the internal options merged 
 * with user-specified options.
 */
export interface LockBaseInternalState {
  /**
   * Lock sharer id. <br>
   * An identifier asserted when sharing a lock. This ID is a unique identifier 
   * assigned for each option (i.e., for each lock request).
   * Note: This ID is a unique identifier assigned to each lock request. 
   *  But if the lock is successfully acquired via the request (i.e., the key is not currently locked), 
   *  this is set to match this `lock` instance's owner ID upon acquisition.
   */
  _sharerId: string;

  /** 
   * Lock owner id. <br>
   * This ID is initially unset and is determined when the lock is acquired. 
   * Upon successful acquisition, the `ownerId` of the lock instance is assigned; 
   * in the case of a reentrant lock, the `ownerId` of the preceding lock is assigned. 
   */
  _ownerId: string | null;

  /** 
   * Context ID. <br>
   * It is used to identify the top-level execution to which a lock request belongs.
   * Lock requests with the same contextId are treated as nested lock requests belonging to the same execution..
   */
  _contextId: string;

  /** 
   * Lock operation ID. <br>
   * An ID used to identify the lock operation itself. It is intended to be derived from the lock key. 
   * Note that even if the keys are identical, if the lock directories differ, a distinct identifier should be used.
   */
  _lockId: string;

  /** Monitoring information to be passed to the callback function. */
  _monitor: Monitor;

  /** Time spent in the queue. */
  _queueTimeSpent: number;

  /** Queue ID. */
  _queueId: string;
}

