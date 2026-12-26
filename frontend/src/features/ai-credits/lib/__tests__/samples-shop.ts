import type { Order, Shop } from '../../../../contracts/billing.contract.ts';

export const shop = (patch: Partial<Shop> = {}): Shop => ({
  configured: true,
  unlimited: false,
  selling: true,
  resumesAt: null,
  supportEmail: 'help@ezcv.test',
  packs: [
    { id: 'small', priceVnd: 25000, credits: 30 },
    { id: 'medium', priceVnd: 59000, credits: 80 },
    { id: 'large', priceVnd: 99000, credits: 150 },
  ],
  donation: null,
  ...patch,
});

export const order = (patch: Partial<Order> = {}): Order => ({
  id: 'o-1',
  code: 'EZCV7K2M9PQR',
  pack: 'small',
  priceVnd: 25000,
  credits: 30,
  state: 'waiting',
  receivedVnd: 0,
  missingVnd: 25000,
  expiresAt: '2026-12-25T03:30:00Z',
  creditsGranted: 0,
  refundedVnd: 0,
  creditsRefunded: 0,
  bank: { name: 'MBBank', account: '0123456789', holder: 'NGUYEN VAN A', qrUrl: 'https://vietqr.app/img?acc=1' },
  supportEmail: 'help@ezcv.test',
  ...patch,
});
