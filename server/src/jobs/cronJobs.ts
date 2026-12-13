import cron from 'node-cron';
import { logger } from '../config/logger.js';
import { AmenityBooking } from '../models/Amenity.js';
import { Asset } from '../models/Asset.js';
import { MaintenanceInvoice } from '../models/MaintenanceInvoice.js';
import { TenancyRecord } from '../models/TenancyRecord.js';
import { Visitor } from '../models/Visitor.js';

export async function runScheduledHousekeeping() {
  const now = new Date();
  try {
    // 1. Mark overdue maintenance invoices idempotently
    await MaintenanceInvoice.updateMany(
      {
        status: { $in: ['Unpaid', 'Partially Paid'] },
        dueDate: { $lt: now },
      },
      { $set: { status: 'Overdue' } }
    );

    // 2. Expire visitor passes past expiresAt
    await Visitor.updateMany(
      {
        passStatus: { $in: ['PENDING', 'APPROVED'] },
        expiresAt: { $lt: now },
      },
      { $set: { passStatus: 'EXPIRED' } }
    );

    // 3. Complete past amenity bookings
    await AmenityBooking.updateMany(
      {
        status: 'CONFIRMED',
        endTime: { $lt: now },
      },
      { $set: { status: 'COMPLETED' } }
    );

    // 4. Flag assets needing service if nextServiceDate passed
    await Asset.updateMany(
      {
        condition: { $in: ['EXCELLENT', 'GOOD', 'FAIR'] },
        nextServiceDate: { $lt: now },
      },
      { $set: { condition: 'NEEDS_SERVICE' } }
    );

    // 5. Log expiring tenancies in next 15 days
    const soon = new Date(now.getTime() + 15 * 86400000);
    const expiringTenancies = await TenancyRecord.countDocuments({
      isCurrent: true,
      agreementEndDate: { $lte: soon, $gte: now },
    });
    if (expiringTenancies > 0) {
      logger.info(`[Cron] ${expiringTenancies} tenancy agreements expiring within 15 days.`);
    }
  } catch (err) {
    logger.error('[Cron] Housekeeping error', err);
  }
}

export function startCronJobs() {
  // Run daily at 01:00 AM IST
  cron.schedule(
    '0 1 * * *',
    () => {
      void runScheduledHousekeeping();
    },
    { timezone: 'Asia/Kolkata' }
  );
  logger.info('Scheduled cron jobs initialized (Asia/Kolkata)');
}
