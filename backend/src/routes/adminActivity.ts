/**
 * routes/adminActivity.ts
 *
 * Admin-only endpoint for verified on-chain Agent ID contract activity.
 * Protected by requireAuth + requireAdmin (server-side session + allowlist).
 */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { requireAuth } from '../middleware/requireAuth.js';
import { requireAdmin } from '../middleware/requireAdmin.js';
import {
  fetchVerifiedOnChainActivity,
  type OnChainActivityRecord,
} from '../services/agentIdActivity.js';

const QuerySchema = z.object({
  search: z.string().max(120).optional().default(''),
  sortBy: z.enum(['blockNumber', 'timestamp', 'address', 'agentIdStatus']).optional().default('blockNumber'),
  sortDir: z.enum(['asc', 'desc']).optional().default('desc'),
  page: z.coerce.number().int().min(1).optional().default(1),
  pageSize: z.coerce.number().int().min(1).max(100).optional().default(25),
  format: z.enum(['json', 'csv']).optional().default('json'),
});

function escapeCsvCell(value: string | number | boolean | null): string {
  const raw = value === null || value === undefined ? '' : String(value);
  // Neutralize spreadsheet formula injection (=, +, -, @)
  const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

function toCsv(records: OnChainActivityRecord[]): string {
  const headers = [
    'Serial Number',
    'Wallet Address',
    'Agent ID Status',
    'Agent ID Handle',
    'Contract Address',
    'Transaction Hash',
    'Block Number',
    'Interaction Timestamp',
  ];
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const row of records) {
    lines.push(
      [
        row.serialNumber,
        row.address,
        row.agentIdStatus,
        row.agentIdHandle ?? '',
        row.contractAddress,
        row.txHash,
        row.blockNumber,
        row.timestamp,
      ]
        .map(escapeCsvCell)
        .join(','),
    );
  }
  return lines.join('\r\n');
}

export async function adminActivityRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/api/admin/agent-id-activity',
    { preHandler: [requireAuth, requireAdmin] },
    async (request, reply) => {
      const parsed = QuerySchema.safeParse(request.query);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'Invalid query parameters.',
          details: parsed.error.flatten().fieldErrors,
        });
      }

      const { search, sortBy, sortDir, page, pageSize, format } = parsed.data;
      const { records, meta } = await fetchVerifiedOnChainActivity();

      const q = search.trim().toLowerCase();
      const filtered = q
        ? records.filter(
            (r) =>
              r.address.toLowerCase().includes(q) ||
              r.txHash.toLowerCase().includes(q) ||
              r.contractAddress.toLowerCase().includes(q) ||
              (r.agentIdHandle?.toLowerCase().includes(q) ?? false) ||
              r.agentIdStatus.toLowerCase().includes(q),
          )
        : records;

      const sorted = [...filtered].sort((a, b) => {
        let cmp = 0;
        if (sortBy === 'blockNumber') {
          cmp = a.blockNumber - b.blockNumber;
        } else if (sortBy === 'timestamp') {
          cmp = a.timestamp.localeCompare(b.timestamp);
        } else if (sortBy === 'address') {
          cmp = a.address.localeCompare(b.address);
        } else {
          cmp = a.agentIdStatus.localeCompare(b.agentIdStatus);
        }
        return sortDir === 'asc' ? cmp : -cmp;
      });

      const numbered: OnChainActivityRecord[] = sorted.map((row, idx) => ({
        serialNumber: idx + 1,
        ...row,
      }));

      if (format === 'csv') {
        const csv = toCsv(numbered);
        return reply
          .header('Content-Type', 'text/csv; charset=utf-8')
          .header('Content-Disposition', 'attachment; filename="agent-id-activity.csv"')
          .send(csv);
      }

      const totalFiltered = numbered.length;
      const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize));
      const safePage = Math.min(page, totalPages);
      const start = (safePage - 1) * pageSize;
      const items = numbered.slice(start, start + pageSize);

      return reply.send({
        items,
        pagination: {
          page: safePage,
          pageSize,
          totalItems: totalFiltered,
          totalPages,
        },
        meta,
      });
    },
  );
}
