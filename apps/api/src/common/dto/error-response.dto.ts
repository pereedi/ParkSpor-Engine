import { ApiProperty } from '@nestjs/swagger';

export class ErrorResponseDto {
  @ApiProperty({ example: 400 })
  statusCode: number;

  @ApiProperty({ example: 'Bad Request' })
  error: string;

  @ApiProperty({
    oneOf: [
      { type: 'string', example: 'Invalid coordinates' },
      { type: 'array', items: { type: 'string' }, example: ['lat must be a latitude number'] },
    ],
  })
  message: string | string[];

  @ApiProperty({ example: '/lots/nearest' })
  path: string;

  @ApiProperty({ example: '2026-12-02T12:00:00.000Z' })
  timestamp: string;

  @ApiProperty({ example: 'req_9f8c7b6a5d4e', required: false })
  requestId?: string;
}
