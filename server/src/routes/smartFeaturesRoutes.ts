import crypto from 'crypto';
import { Router } from 'express';
import QRCode from 'qrcode';
import { z } from 'zod';
import { assertFlatAccess, assertSocietyAccess, authenticate, requireRoles } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { Amenity, AmenityBooking } from '../models/Amenity.js';
import { ParkingReservation, ParkingSlot } from '../models/Parking.js';
import { Vehicle } from '../models/Vehicle.js';
import { Visitor } from '../models/Visitor.js';
import { emitToRoom } from '../sockets/socketServer.js';
import { ROLES } from '../utils/constants.js';
import { AppError, ConflictError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import { sendSuccess } from '../utils/response.js';

export const vehicleRouter = Router();
export const parkingRouter = Router();
export const visitorRouter = Router();
export const amenityRouter = Router();
export const bookingRouter = Router();

vehicleRouter.use(authenticate);
parkingRouter.use(authenticate);
visitorRouter.use(authenticate);
amenityRouter.use(authenticate);
bookingRouter.use(authenticate);

// --- VEHICLES ---
vehicleRouter.get('/', async (req, res, next) => {
  try {
    const filter: Record<string, unknown> = { societyId: req.auth!.societyId, isActive: true };
    if (req.auth!.role === ROLES.FLAT_MEMBER) filter.flatId = req.auth!.flatId;
    else if (req.auth!.role === ROLES.WING_PRESIDENT && req.auth!.wingId) filter.wingId = req.auth!.wingId;
    const vehicles = await Vehicle.find(filter).populate('flatId', 'flatNumber').populate('parkingSlotId', 'slotNumber zone').lean();
    sendSuccess(res, vehicles);
  } catch (err) {
    next(err);
  }
});

vehicleRouter.post(
  '/',
  validateBody(
    z.object({
      flatId: z.string().optional(),
      registrationNumber: z.string().min(4),
      vehicleType: z.enum(['TWO_WHEELER', 'FOUR_WHEELER', 'EV', 'OTHER']),
      makeModel: z.string().min(2),
      color: z.string().optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const targetFlatId = req.body.flatId || req.auth!.flatId;
      if (!targetFlatId) throw new AppError('Flat ID is required to register a vehicle', 400, 'FLAT_REQUIRED');
      assertFlatAccess(req, targetFlatId);

      const vehicle = await Vehicle.create({
        societyId: req.auth!.societyId,
        wingId: req.auth!.wingId,
        flatId: targetFlatId,
        ownerUserId: req.auth!.userId,
        registrationNumber: req.body.registrationNumber.toUpperCase(),
        vehicleType: req.body.vehicleType,
        makeModel: req.body.makeModel,
        color: req.body.color,
      });
      sendSuccess(res, vehicle, 'Vehicle registered', 201);
    } catch (err) {
      next(err);
    }
  }
);

// --- PARKING ---
parkingRouter.get('/slots', async (req, res, next) => {
  try {
    const filter: Record<string, unknown> = { societyId: req.auth!.societyId, isActive: true };
    if (req.query.slotType) filter.slotType = req.query.slotType;
    if (req.auth!.role === ROLES.FLAT_MEMBER && req.query.mine === 'true') {
      filter.assignedFlatId = req.auth!.flatId;
    }
    const slots = await ParkingSlot.find(filter)
      .populate('wingId', 'name code')
      .populate('assignedFlatId', 'flatNumber')
      .sort({ slotNumber: 1 })
      .lean();
    sendSuccess(res, slots);
  } catch (err) {
    next(err);
  }
});

parkingRouter.post(
  '/slots',
  requireRoles(ROLES.MAIN_PRESIDENT, ROLES.WING_PRESIDENT),
  validateBody(
    z.object({
      wingId: z.string().optional(),
      slotNumber: z.string().min(1),
      zone: z.string().default('Basement 1'),
      slotType: z.enum(['TWO_WHEELER', 'FOUR_WHEELER', 'EV', 'ACCESSIBLE', 'VISITOR']),
    })
  ),
  async (req, res, next) => {
    try {
      const slot = await ParkingSlot.create({
        ...req.body,
        slotNumber: req.body.slotNumber.toUpperCase(),
        societyId: req.auth!.societyId,
        wingId: req.auth!.role === ROLES.WING_PRESIDENT ? req.auth!.wingId : req.body.wingId,
      });
      sendSuccess(res, slot, 'Parking slot created', 201);
    } catch (err) {
      next(err);
    }
  }
);

parkingRouter.post(
  '/slots/:id/assign',
  requireRoles(ROLES.MAIN_PRESIDENT, ROLES.WING_PRESIDENT),
  validateBody(z.object({ flatId: z.string() })),
  async (req, res, next) => {
    try {
      const slot = await ParkingSlot.findById(req.params.id);
      if (!slot) throw new NotFoundError('Parking slot');
      assertSocietyAccess(req, slot.societyId);
      if (slot.assignedFlatId && slot.assignedFlatId.toString() !== req.body.flatId) {
        throw new ConflictError('Parking slot is already assigned to another flat');
      }
      slot.assignedFlatId = req.body.flatId as any;
      slot.status = 'ASSIGNED';
      await slot.save();
      sendSuccess(res, slot, 'Parking slot assigned');
    } catch (err) {
      next(err);
    }
  }
);

parkingRouter.get('/reservations', async (req, res, next) => {
  try {
    const filter: Record<string, unknown> = { societyId: req.auth!.societyId };
    if (req.auth!.role === ROLES.FLAT_MEMBER) filter.flatId = req.auth!.flatId;
    const list = await ParkingReservation.find(filter).populate('slotId', 'slotNumber zone').populate('flatId', 'flatNumber').sort({ startTime: -1 }).lean();
    sendSuccess(res, list);
  } catch (err) {
    next(err);
  }
});

parkingRouter.post(
  '/reservations',
  validateBody(
    z.object({
      slotId: z.string(),
      guestName: z.string().min(2),
      vehicleNumber: z.string().min(4),
      startTime: z.string(),
      endTime: z.string(),
    })
  ),
  async (req, res, next) => {
    try {
      const flatId = req.auth!.flatId;
      if (!flatId) throw new ForbiddenError('Flat membership required to book visitor parking');
      const slot = await ParkingSlot.findById(req.body.slotId);
      if (!slot) throw new NotFoundError('Parking slot');
      assertSocietyAccess(req, slot.societyId);
      if (slot.slotType !== 'VISITOR' && slot.status === 'ASSIGNED') {
        throw new ConflictError('Only visitor slots or unassigned slots can be reserved');
      }

      const start = new Date(req.body.startTime);
      const end = new Date(req.body.endTime);
      if (end <= start) throw new AppError('End time must be after start time', 400, 'INVALID_TIME_RANGE');

      // Atomic-style overlap check
      const overlapping = await ParkingReservation.findOne({
        slotId: slot._id,
        status: 'CONFIRMED',
        startTime: { $lt: end },
        endTime: { $gt: start },
      });
      if (overlapping) {
        throw new ConflictError('Parking slot is already reserved during this time range');
      }

      const qrToken = `PK-${crypto.randomBytes(10).toString('hex')}`;
      const reservation = await ParkingReservation.create({
        societyId: req.auth!.societyId,
        wingId: req.auth!.wingId,
        flatId,
        slotId: slot._id,
        requestedBy: req.auth!.userId,
        guestName: req.body.guestName,
        vehicleNumber: req.body.vehicleNumber.toUpperCase(),
        startTime: start,
        endTime: end,
        qrToken,
      });

      const qrDataUrl = await QRCode.toDataURL(qrToken);
      emitToRoom(`society:${req.auth!.societyId}`, 'parking:updated', { slotId: slot._id });
      sendSuccess(res, { reservation, qrDataUrl }, 'Visitor parking pass created', 201);
    } catch (err) {
      next(err);
    }
  }
);

// --- VISITORS ---
visitorRouter.get('/', async (req, res, next) => {
  try {
    const filter: Record<string, unknown> = { societyId: req.auth!.societyId };
    if (req.auth!.role === ROLES.FLAT_MEMBER) filter.flatId = req.auth!.flatId;
    else if (req.auth!.role === ROLES.WING_PRESIDENT && req.auth!.wingId) filter.wingId = req.auth!.wingId;
    const list = await Visitor.find(filter).populate('flatId', 'flatNumber').sort({ expectedArrival: -1 }).limit(100).lean();
    sendSuccess(res, list);
  } catch (err) {
    next(err);
  }
});

visitorRouter.post(
  '/',
  validateBody(
    z.object({
      visitorName: z.string().min(2),
      phone: z.string().optional(),
      purpose: z.string().min(2),
      vehicleNumber: z.string().optional(),
      expectedArrival: z.string(),
      validHours: z.number().int().min(1).max(72).default(12),
    })
  ),
  async (req, res, next) => {
    try {
      if (!req.auth!.flatId || !req.auth!.wingId) {
        throw new ForbiddenError('Flat assignment required to issue visitor passes');
      }
      const arrival = new Date(req.body.expectedArrival);
      const expiresAt = new Date(arrival.getTime() + req.body.validHours * 3600 * 1000);
      const qrToken = `VIS-${crypto.randomBytes(12).toString('hex')}`;

      const visitor = await Visitor.create({
        societyId: req.auth!.societyId,
        wingId: req.auth!.wingId,
        flatId: req.auth!.flatId,
        requestedBy: req.auth!.userId,
        visitorName: req.body.visitorName,
        phone: req.body.phone,
        purpose: req.body.purpose,
        vehicleNumber: req.body.vehicleNumber?.toUpperCase(),
        expectedArrival: arrival,
        expiresAt,
        qrToken,
        passStatus: 'APPROVED',
      });

      const qrDataUrl = await QRCode.toDataURL(qrToken);
      sendSuccess(res, { visitor, qrDataUrl }, 'Visitor QR pass generated', 201);
    } catch (err) {
      next(err);
    }
  }
);

visitorRouter.post(
  '/verify-qr',
  requireRoles(ROLES.MAIN_PRESIDENT, ROLES.WING_PRESIDENT),
  validateBody(z.object({ qrToken: z.string().min(6), action: z.enum(['CHECK_IN', 'CHECK_OUT']).default('CHECK_IN') })),
  async (req, res, next) => {
    try {
      const visitor = await Visitor.findOne({ qrToken: req.body.qrToken, societyId: req.auth!.societyId });
      if (!visitor) throw new NotFoundError('Visitor QR pass');
      if (visitor.passStatus === 'CANCELLED') throw new AppError('Visitor pass was cancelled', 400, 'PASS_CANCELLED');
      if (visitor.expiresAt < new Date() || visitor.passStatus === 'EXPIRED') {
        visitor.passStatus = 'EXPIRED';
        await visitor.save();
        throw new AppError('Visitor QR pass has expired', 410, 'PASS_EXPIRED');
      }

      if (req.body.action === 'CHECK_IN') {
        visitor.passStatus = 'CHECKED_IN';
        visitor.entryTime = new Date();
      } else {
        visitor.passStatus = 'CHECKED_OUT';
        visitor.exitTime = new Date();
      }
      visitor.verifiedBy = req.auth!.userId as any;
      await visitor.save();
      sendSuccess(res, visitor, `Visitor ${req.body.action.toLowerCase().replace('_', ' ')} recorded`);
    } catch (err) {
      next(err);
    }
  }
);

visitorRouter.post('/:id/cancel', async (req, res, next) => {
  try {
    const v = await Visitor.findById(req.params.id);
    if (!v) throw new NotFoundError('Visitor pass');
    assertSocietyAccess(req, v.societyId);
    assertFlatAccess(req, v.flatId);
    v.passStatus = 'CANCELLED';
    await v.save();
    sendSuccess(res, v, 'Visitor pass cancelled');
  } catch (err) {
    next(err);
  }
});

// --- AMENITIES & BOOKINGS ---
amenityRouter.get('/', async (req, res, next) => {
  try {
    const amenities = await Amenity.find({ societyId: req.auth!.societyId, isActive: true }).lean();
    sendSuccess(res, amenities);
  } catch (err) {
    next(err);
  }
});

amenityRouter.post(
  '/',
  requireRoles(ROLES.MAIN_PRESIDENT),
  validateBody(
    z.object({
      name: z.string().min(2),
      category: z.enum(['Clubhouse', 'Gym', 'Swimming Pool', 'Garden', 'Party Hall', 'Community Hall', 'Indoor Games', 'Sports Court', 'Other']),
      description: z.string().optional(),
      openingHours: z.string().default('06:00 AM - 10:00 PM'),
      capacity: z.number().int().min(1).default(20),
      hourlyChargePaise: z.number().int().min(0).default(0),
      requiresApproval: z.boolean().default(false),
    })
  ),
  async (req, res, next) => {
    try {
      const amenity = await Amenity.create({ ...req.body, societyId: req.auth!.societyId });
      sendSuccess(res, amenity, 'Amenity created', 201);
    } catch (err) {
      next(err);
    }
  }
);

bookingRouter.get('/', async (req, res, next) => {
  try {
    const filter: Record<string, unknown> = { societyId: req.auth!.societyId };
    if (req.auth!.role === ROLES.FLAT_MEMBER && req.query.all !== 'true') filter.userId = req.auth!.userId;
    else if (req.auth!.role === ROLES.WING_PRESIDENT && req.auth!.wingId) filter.wingId = req.auth!.wingId;
    if (req.query.amenityId) filter.amenityId = req.query.amenityId;
    if (req.query.bookingDate) filter.bookingDate = req.query.bookingDate;

    const bookings = await AmenityBooking.find(filter)
      .populate('amenityId', 'name category hourlyChargePaise')
      .populate('userId', 'fullName')
      .populate('flatId', 'flatNumber')
      .sort({ bookingDate: -1, slotKey: 1 })
      .lean();
    sendSuccess(res, bookings);
  } catch (err) {
    next(err);
  }
});

bookingRouter.post(
  '/',
  validateBody(
    z.object({
      amenityId: z.string(),
      bookingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      slotKey: z.string().min(3),
      guestsCount: z.number().int().min(1).default(1),
    })
  ),
  async (req, res, next) => {
    try {
      const amenity = await Amenity.findById(req.body.amenityId);
      if (!amenity || amenity.status !== 'OPEN') throw new NotFoundError('Available amenity');
      assertSocietyAccess(req, amenity.societyId);
      if (req.body.guestsCount > amenity.capacity) {
        throw new AppError(`Exceeds amenity capacity (${amenity.capacity})`, 400, 'CAPACITY_EXCEEDED');
      }

      const [startHour] = req.body.slotKey.split('-');
      const startTime = new Date(`${req.body.bookingDate}T${startHour}:00+05:30`);
      const endTime = new Date(startTime.getTime() + 2 * 3600 * 1000);

      const existingBooking = await AmenityBooking.findOne({
        amenityId: amenity._id,
        bookingDate: req.body.bookingDate,
        slotKey: req.body.slotKey,
        status: { $in: ['PENDING_APPROVAL', 'CONFIRMED'] },
      });
      if (existingBooking) {
        throw new ConflictError('Amenity is already booked for this date and time slot');
      }

      // Unique partial index on (amenityId, bookingDate, slotKey) also guards against concurrent double bookings!
      const booking = await AmenityBooking.create({
        societyId: req.auth!.societyId,
        wingId: req.auth!.wingId,
        flatId: req.auth!.flatId,
        amenityId: amenity._id,
        userId: req.auth!.userId,
        bookingDate: req.body.bookingDate,
        slotKey: req.body.slotKey,
        startTime,
        endTime,
        guestsCount: req.body.guestsCount,
        chargePaise: amenity.hourlyChargePaise,
        paymentStatus: amenity.hourlyChargePaise > 0 ? 'UNPAID' : 'FREE',
        status: amenity.requiresApproval ? 'PENDING_APPROVAL' : 'CONFIRMED',
        confirmationCode: `BK-${Date.now().toString().slice(-6)}-${Math.floor(10 + Math.random() * 90)}`,
      });

      emitToRoom(`society:${req.auth!.societyId}`, 'amenity:booked', { amenityId: amenity._id, bookingDate: req.body.bookingDate });
      sendSuccess(res, booking, 'Amenity booked successfully', 201);
    } catch (err) {
      next(err);
    }
  }
);

bookingRouter.patch('/:id/cancel', async (req, res, next) => {
  try {
    const b = await AmenityBooking.findById(req.params.id);
    if (!b) throw new NotFoundError('Amenity booking');
    assertSocietyAccess(req, b.societyId);
    if (req.auth!.role === ROLES.FLAT_MEMBER && b.userId.toString() !== req.auth!.userId) {
      throw new ForbiddenError('Cannot cancel another member’s booking');
    }
    b.status = 'CANCELLED';
    await b.save();
    sendSuccess(res, b, 'Booking cancelled');
  } catch (err) {
    next(err);
  }
});
