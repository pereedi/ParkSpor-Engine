import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { DatabaseService } from '../database/database.service';
import { HealthController } from './health.controller';
import { HealthService } from './health.service';

describe('HealthController', () => {
  let controller: HealthController;
  const mockDatabaseService = {
    ping: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        HealthService,
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string, defaultVal?: unknown) =>
              key === 'nodeEnv' ? 'test' : defaultVal,
            ),
          },
        },
        {
          provide: DatabaseService,
          useValue: mockDatabaseService,
        },
      ],
    }).compile();

    controller = module.get<HealthController>(HealthController);
  });

  it('returns status ok when database is connected', async () => {
    mockDatabaseService.ping.mockResolvedValue({ connected: true, latencyMs: 2 });

    const res = await controller.getHealth({});
    expect(res.status).toBe('ok');
    expect(res.service).toBe('parkspot-api');
    expect(res.environment).toBe('test');
    expect(res.database.connected).toBe(true);
  });

  it('returns status degraded when database is unreachable', async () => {
    mockDatabaseService.ping.mockResolvedValue({
      connected: false,
      error: 'connect ECONNREFUSED',
    });

    const res = await controller.getHealth({ echo: 'ping-1' });
    expect(res.status).toBe('degraded');
    expect(res.echo).toBe('ping-1');
    expect(res.database.connected).toBe(false);
  });
});
