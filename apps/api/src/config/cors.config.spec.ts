import { buildCorsOptions } from './cors.config';

describe('buildCorsOptions', () => {
  const options = buildCorsOptions([
    'http://localhost:5173',
    'capacitor://localhost',
  ]);
  const originFn = options.origin as (
    origin: string | undefined,
    cb: (err: Error | null, allow?: boolean) => void,
  ) => void;

  it('allows requests without Origin header (Flutter mobile native HTTP client)', (done) => {
    originFn(undefined, (err, allow) => {
      expect(err).toBeNull();
      expect(allow).toBe(true);
      done();
    });
  });

  it('allows configured React web and mobile Capacitor origins', (done) => {
    originFn('http://localhost:5173/', (err, allow) => {
      expect(err).toBeNull();
      expect(allow).toBe(true);
      done();
    });
  });

  it('rejects unlisted origins', (done) => {
    originFn('https://malicious.example.com', (err, allow) => {
      expect(err).toBeInstanceOf(Error);
      expect(allow).toBeUndefined();
      done();
    });
  });
});
