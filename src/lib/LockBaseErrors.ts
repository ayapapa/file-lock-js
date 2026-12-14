/** Type of LockeError proerties. */
export type LockErrorProps = Record<string, unknown>;

/** Error codes for LockBase */
export type LockErrorCode = 'LockError' | 'Deadlock' | 'TtlExceeded' | 'AcquisitionTimeout' 
  | 'InvalidError' | 'ReleaseFailed' | 'MaxRequestsExceeded' | 'QueueTimeout' | 'NotImplemented';

/**
 * Basic lock handling error. 
 */
export class LockError<C extends string = LockErrorCode> extends Error {
  public code:string = 'LockError';
  /**
   * Constructor.
   * @param msg     - Error message.
   * @param params  - Parameters.
   * @param params.code   - Error code.
   * @param params.props  - Additional properties. 
   */
  constructor(msg: string, params?: { code?: C, props?: LockErrorProps | null}) {
    super(msg);
    Object.defineProperty(this, 'message', {
      value: msg,
      enumerable: true,
      configurable: true,
      writable: true,
    });
    const props = {...params?.props};
    this.code = (params?.code) ?? 'LockError';
    Object.assign(this, props);
  }
};

/**
 * Deadlock detection error. 
 */
export class DeadlockDetected extends LockError {
  /**
   * Constructor.
   * @param msg     - Error message.
   * @param params  - Parameters.
   * @param params.key    - `lock key`.
   * @param params.props  - Additional properties. 
   */
  constructor(msg?: string, params?: { key: string, props?: LockErrorProps }) {
    msg = msg || 'A deadlock was detected.';
    const props = {...params?.props};
    params?.key && (props.key = params?.key);
    super(msg, { code: 'Deadlock' , props });
  }
};

/**
 * TTL exceeded error.
 */
export class TTLExceeded extends LockError {
  /**
   * Constructor.
   * @param msg     - Error message.
   * @param params  - Parameters.
   * - ttlMs: `number`  The specified validity period (time to live) in milliseconds of the lock. 
   * @param params.key    - `lock key`.
   * @param params.ttlMs  - The specified validity period (time to live) in milliseconds of the lock.
   * @param params.props  - Additional properties. 
   */
  constructor(msg?: string, params?: { ttlMs: number, key: string, props?: LockErrorProps }) {
    const ttlMs = params?.ttlMs;
    msg = msg || `The maximum processing time(${ttlMs ?? "options.ttlMs"} milliseconds) while locked has been exceeded.`;
    const props = {...params?.props };
    if (ttlMs != null) props.ttlMs = ttlMs;
    if (params?.key != null) props.key = params.key;
    super(msg, { code: 'TtlExceeded', props });
  }
};

/** Already locked error. */
export class LockAcquisitionTimeout extends LockError {
  /**
   * Constructor.
   * @param msg     - Error message.
   * @param params  - Parameters.
   * @param params.key        - `lock key`.
   * @param params.timeoutMs  - Maximum wait time to acquire a lock (in milliseconds).
   * @param params.reason     - Reason. 'LockInProgress', 'QueueTimeout', or any `string`. 
   * @param params.props      - Additional properties. 
   */
  constructor(msg?: string, params?: { 
    key: string, 
    timeoutMs?: number, 
    reason?: string,
    props?: LockErrorProps
   }) {
    msg = msg || `The lock could not be acquired within the specified timeout.`;
    const props = {...params, ...params?.props};
    delete props.props;
    super(msg, { code:'AcquisitionTimeout' , props });
  }
};

/** Invalid options or configuration error. */
class InvalidObjectValueType extends LockError {
  /**
   * Constructor.
   * @param msg     - Error message.
   * @param type    - Type of the object.
   * @param params  - Parameters.
   * @param params.name   - Invalid property name(s).
   * @param params.props  - Additional properties.
   */
  constructor(msg: string | undefined, type : 'options' | 'configuration', params?: { name?: string | string[], props?: LockErrorProps } ) {
    const name: string | string[] | undefined = params?.name;
    msg = msg || `The specified ${type} contains values of invalid types.`;
    const props = {...params?.props};
    if (name) {
      if (typeof name === 'string') 
        props.name = name;
      else
        props.names = name;
    }
    super(msg, { code: 'InvalidError' , props });
  }
};

/** Invalid configuration error. */
export class InvalidConfiguration extends InvalidObjectValueType {
  /**
   * Constructor.
   * @param msg     - Error message.
   * @param params  - Parameters.
   * @param params.name   - Invalid property name(s).
   * @param params.props  - Additional properties.
   */
  constructor(msg?: string, params?: { name?: string | string[], props?: LockErrorProps } ) {
    super(msg, 'configuration', params);
  }
};

/** Invalid options error. */
export class InvalidOptions extends InvalidObjectValueType {
  /**
   * Constructor.
   * @param msg     - Error message.
   * @param params  - Parameters.
   * @param params.name   - Invalid property name(s).
   * @param params.props  - Additional properties.
   */
  constructor(msg?: string, params?: { name?: string | string[], props?: LockErrorProps } ) {
    super(msg, 'options', params);
  }
};

/** 
 * Processing was interrupted due to a failure to release the lock or decrement the lock counter. 
 * As this is likely caused by a file I/O error, a system check is recommended. 
 * Additionally, files or directories such as lock files or shared lock information
 * may remain, so they must be manually deleted.
 */
export class ReleaseFailed extends LockError {
  /**
   * Constructor.
   * @param msg     - Error message.
   * @param params  - Parameters.
   * @param params.key    - `lock key`.
   * @param params.props  - Additional properties.
   */
  constructor(msg?: string, params?: { key: string, props?: LockErrorProps }) {
    msg = msg || "Processing is interrupted because the lock release or lock counter decrement failed.";
    const props = { ...params?.props };
    params?.key     && (props.key = params?.key);
    
    super(msg, { code: 'ReleaseFailed' , props });
  }
};

/**
 * An error that occurs when the maximum number of all lock requests, including those currently pending and being processed. 
 */
export class LockRequestsExceeded extends LockError {
  /**
   * Constructor.
   * @param msg     - Error message.
   * @param params  - Parameters.
   * @param params.key          - `lock key`.
   * @param params.maxRequests  - Maximum number of lock requests in the lock request queue.
   * @param params.props        - Additional properties.
   */
  constructor(msg?: string, params?: { maxRequests: number, key: string, props?: LockErrorProps }) {
    msg = msg || "The number of lock requests exceeds the allowable limit.";
    const props = { ...params?.props };
    params && (props.maxRequests = params.maxRequests) && (props.key = params.key);
    super(msg, { code: 'MaxRequestsExceeded' , props });
  }
};
