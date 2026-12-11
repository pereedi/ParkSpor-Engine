import { NodeEnvironment, validateEnvironment } from './env.validation';

describe('validateEnvironment', () => {
  it('applies sensible defaults when optional values are omitted', () => {
    const validated = validateEnvironment({});
    expect(validated.NODE_ENV).toBe(NodeEnvironment.Development);
    expect(validated.PORT).toBe(3000);
    expect(validated.BOOKING_HOLD_MINUTES).toBe(10);
    expect(validated.KINGSCHAT_ENABLED).toBe(false);
  });

  it('parses valid custom port and boolean flags', () => {
    const validated = validateEnvironment({
      NODE_ENV: 'production',
      PORT: '8080',
      DATABASE_SSL: 'true',
      KINGSCHAT_ENABLED: 'false',
    });

    expect(validated.NODE_ENV).toBe(NodeEnvironment.Production);
    expect(validated.PORT).toBe(8080);
    expect(validated.DATABASE_SSL).toBe(true);
    expect(validated.KINGSCHAT_ENABLED).toBe(false);
  });

  it('throws on invalid PORT or NODE_ENV values', () => {
    expect(() =>
      validateEnvironment({
        PORT: '99999',
      }),
    ).toThrow(/Environment validation failed/);

    expect(() =>
      validateEnvironment({
        NODE_ENV: 'staging-invalid',
      }),
    ).toThrow(/Environment validation failed/);
  });
});
