import { QueueManager } from './QueueManager.ts';

/** Type of the log output object. */
export type LogProvider = Pick<Console, 'log' | 'trace' | 'debug' | 'info' | 'warn' | 'error' > & {fatal?: (...args: any[]) => void};

/** Basic config */
export interface LockBaseConfig {

  /**
   * External logger. 
   * Default is `console`.
   */
  logger?: LogProvider;

  /**
   * Queue manager.
   * Specifying a `QueueManager` instance enables a lock request queuing system that operates according to the configured settings.
   * If `undefined` is specified, disable a lock request queuing system.
   * The default value is the process-wide default queue manager (`QueueManager({ maxConcurrency: 5, maxRequests: 500 })`).
   */
  queueManager?: QueueManager | undefined;

  /**
   * @internal
   * Whether to execute in debug mode. <br>
   * If `true`:
   * - Process-related information is added to the lock information file.
   * - History tracking is enabled.
   * - If no logger is specified, or if `console` is specified as the logger, `trace` and `debug` logs from this library are output.   
   * This is a debug flag for this class and is intended for use only during development.
   * However, if an external logger is injected, it cannot be controlled; 
   * please adjust the log level yourself as necessary.
   * Default is `false`.
   */
  _debug?: boolean;
}
