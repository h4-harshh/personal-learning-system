import mongoose from 'mongoose';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { withOptionalTransaction } from './config/database.js';

describe('withOptionalTransaction', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('executes inside a transaction when supported and always ends the session', async () => {
    const endSession = vi.fn().mockResolvedValue(undefined);
    const withTransaction = vi.fn(async (cb: () => Promise<void>) => {
      await cb();
    });
    const fakeSession = {
      withTransaction,
      endSession,
    } as unknown as mongoose.ClientSession;

    vi.spyOn(mongoose, 'startSession').mockResolvedValue(fakeSession);

    const observedSessions: Array<mongoose.ClientSession | undefined> = [];
    const result = await withOptionalTransaction(async (session) => {
      observedSessions.push(session);
      return 'ok';
    });

    expect(result).toBe('ok');
    expect(observedSessions).toEqual([fakeSession]);
    expect(withTransaction).toHaveBeenCalledTimes(1);
    expect(endSession).toHaveBeenCalledTimes(1);
  });

  it('falls back to non-transactional execution only on unsupported standalone errors', async () => {
    const endSession = vi.fn().mockResolvedValue(undefined);
    const unsupportedErr = Object.assign(
      new Error('Transaction numbers are only allowed on a replica set member or mongos'),
      { code: 20, codeName: 'IllegalOperation' },
    );
    const withTransaction = vi.fn().mockRejectedValue(unsupportedErr);
    const fakeSession = {
      withTransaction,
      endSession,
    } as unknown as mongoose.ClientSession;

    vi.spyOn(mongoose, 'startSession').mockResolvedValue(fakeSession);

    const observedSessions: Array<mongoose.ClientSession | undefined> = [];
    const result = await withOptionalTransaction(async (session) => {
      observedSessions.push(session);
      return 'fallback-ok';
    });

    expect(result).toBe('fallback-ok');
    expect(observedSessions).toEqual([undefined]);
    expect(endSession).toHaveBeenCalledTimes(1);
  });

  it('propagates genuine database errors without falling back and ends the session', async () => {
    const endSession = vi.fn().mockResolvedValue(undefined);
    const dbError = Object.assign(new Error('Write conflict'), { code: 112 });
    const withTransaction = vi.fn().mockRejectedValue(dbError);
    const fakeSession = {
      withTransaction,
      endSession,
    } as unknown as mongoose.ClientSession;

    vi.spyOn(mongoose, 'startSession').mockResolvedValue(fakeSession);

    const operation = vi.fn().mockResolvedValue('should-not-run');
    await expect(withOptionalTransaction(operation)).rejects.toThrow('Write conflict');

    expect(operation).not.toHaveBeenCalled();
    expect(endSession).toHaveBeenCalledTimes(1);
  });
});
