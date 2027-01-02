import 'dotenv/config';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { initialize, transact } from '../store.js';

export interface MigrationReport {
  dryRun: boolean;
  totalOrdersScanned: number;
  cancelledFound: number;
  updated: number;
  timestampsRecoveredFromActivity: number;
  timestampsLeftUnset: number;
  samples: {
    id: string;
    number: string;
    previousStatus: string;
    hasReason: boolean;
    hasActor: boolean;
    recoveredRejectedAt: boolean;
    hasInvoice: boolean;
    receivedPaise: number;
  }[];
}

/**
 * Idempotent migration converting persisted legacy `Cancelled` orders to `Rejected`.
 * - Preserves reason, actor (copied to `rejectedBy`), invoice number/snapshot, and payment totals.
 * - Recovers `rejectedAt` ONLY from an existing `order.cancel` activity record; never invents a timestamp.
 * - Re-running makes no further changes once orders are converted.
 */
export async function migrateCancelledToRejected(options: {
  dryRun?: boolean;
} = {}): Promise<MigrationReport> {
  const dryRun = options.dryRun !== false;
  const report: MigrationReport = {
    dryRun,
    totalOrdersScanned: 0,
    cancelledFound: 0,
    updated: 0,
    timestampsRecoveredFromActivity: 0,
    timestampsLeftUnset: 0,
    samples: [],
  };

  await transact((s) => {
    report.totalOrdersScanned = s.orders.length;

    const cancelTimes = new Map<string, string>();
    for (const ev of s.activity) {
      if (ev.action === 'order.cancel' && typeof ev.record === 'string' && typeof ev.at === 'string' && ev.at) {
        const existing = cancelTimes.get(ev.record);
        if (!existing || ev.at > existing) {
          cancelTimes.set(ev.record, ev.at);
        }
      }
    }

    for (const o of s.orders) {
      if ((o.status as string) !== 'Cancelled') continue;
      report.cancelledFound += 1;
      const recoveredAt = o.rejectedAt || cancelTimes.get(o.id);
      if (recoveredAt) {
        report.timestampsRecoveredFromActivity += 1;
      } else {
        report.timestampsLeftUnset += 1;
      }

      if (report.samples.length < 25) {
        report.samples.push({
          id: o.id,
          number: o.number,
          previousStatus: o.status,
          hasReason: Boolean(o.reason),
          hasActor: Boolean(o.rejectedBy || o.cancelledBy),
          recoveredRejectedAt: Boolean(recoveredAt),
          hasInvoice: Boolean(o.invoice),
          receivedPaise: o.received,
        });
      }

      if (!dryRun) {
        o.status = 'Rejected';
        if (!o.rejectedBy && o.cancelledBy) {
          o.rejectedBy = o.cancelledBy;
        }
        if (!o.rejectedAt && recoveredAt) {
          o.rejectedAt = recoveredAt;
        }
        report.updated += 1;
      }
    }
  });

  return report;
}

async function main() {
  const args = process.argv.slice(2);
  const applyFlag = args.includes('--apply');
  const dryRun = !applyFlag || args.includes('--dry-run');
  const uri = process.env.MONGODB_URI || '';
  if (!uri) {
    console.error('Set MONGODB_URI in the environment before running this migration.');
    process.exit(1);
  }

  await mongoose.connect(uri);
  await initialize();
  try {
    const report = await migrateCancelledToRejected({ dryRun });
    console.info(JSON.stringify(report, null, 2));
    if (dryRun) {
      console.info(
        `Dry run complete: ${report.cancelledFound} legacy Cancelled order(s) found. Re-run with --apply after taking a database backup.`,
      );
    } else {
      console.info(`Migration complete: ${report.updated} order(s) migrated from Cancelled to Rejected.`);
    }
  } finally {
    await mongoose.disconnect();
  }
}

const isDirectExecution =
  process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];

if (isDirectExecution) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
