import bcrypt from 'bcryptjs';
import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { Amenity, AmenityBooking } from '../models/Amenity.js';
import { Announcement } from '../models/Announcement.js';
import { Asset } from '../models/Asset.js';
import { Budget } from '../models/Budget.js';
import { Complaint } from '../models/Complaint.js';
import { Event } from '../models/Event.js';
import { Expense } from '../models/Expense.js';
import { FamilyMember } from '../models/FamilyMember.js';
import { FinancialAccount } from '../models/FinancialAccount.js';
import { Flat } from '../models/Flat.js';
import { Floor } from '../models/Floor.js';
import { IncomeRecord } from '../models/IncomeRecord.js';
import { MaintenanceInvoice } from '../models/MaintenanceInvoice.js';
import { MaintenanceRule } from '../models/MaintenanceRule.js';
import { Meeting } from '../models/Meeting.js';
import { Membership } from '../models/Membership.js';
import { OwnershipRecord } from '../models/OwnershipRecord.js';
import { ParkingSlot } from '../models/Parking.js';
import { Payment } from '../models/Payment.js';
import { Poll } from '../models/Poll.js';
import { Society } from '../models/Society.js';
import { TenancyRecord } from '../models/TenancyRecord.js';
import { User } from '../models/User.js';
import { Vehicle } from '../models/Vehicle.js';
import { Wing } from '../models/Wing.js';
import { WorkOrder } from '../models/WorkOrder.js';
import { Worker } from '../models/Worker.js';
import { EXPENSE_CATEGORIES, MEMBERSHIP_TYPES, ROLES, WORKER_CATEGORIES } from '../utils/constants.js';

export async function runSeed() {
  const existingSociety = await Society.findOne({ code: 'GVR-DEMO' });
  if (existingSociety) {
    logger.info('[Seed] Demo society GVR-DEMO already seeded. Skipping duplicate creation.');
    return { skipped: true, societyId: existingSociety._id.toString() };
  }

  const demoPassword = env.MAIN_PRESIDENT_PASSWORD || 'DemoPass@2026!';
  const passwordHash = await bcrypt.hash(demoPassword, 10);

  // 1. Main President
  const mainPresident = await User.findOneAndUpdate(
    { email: env.MAIN_PRESIDENT_EMAIL || 'president@greenvalley.demo' },
    {
      $setOnInsert: {
        fullName: 'Rajesh Patel (Demo Main President)',
        email: env.MAIN_PRESIDENT_EMAIL || 'president@greenvalley.demo',
        phone: '+91-9800000001',
        passwordHash,
        isEmailVerified: true,
        language: 'en',
      },
    },
    { upsert: true, new: true }
  );

  // 2. Demo Society
  const society = await Society.create({
    name: 'Green Valley Residency (Demo)',
    code: 'GVR-DEMO',
    registrationNumber: 'GJ-SOC-2019-0421',
    establishmentYear: 2019,
    address: {
      line1: '120 Ring Road, Near Botanical Park',
      city: 'Ahmedabad',
      state: 'Gujarat',
      pincode: '380054',
    },
    contact: {
      email: 'office@greenvalley.demo',
      phone: '+91-79-26000000',
    },
    bankDisplayInfo: {
      bankName: 'State Bank of Demo',
      accountHolderName: 'Green Valley Co-op Housing Society',
      maskedAccountNumber: 'XXXXXX4521',
      ifscCode: 'SBIN0001234',
      upiId: 'greenvalley@demo.upi',
    },
    emergencyContacts: [
      { label: 'Main Gate Security', phone: '+91-9800000999', category: 'Security' },
      { label: 'Lift Emergency Helpline', phone: '+91-9800000888', category: 'Lift' },
      { label: 'National Emergency', phone: '112', category: 'Emergency' },
      { label: 'Fire Brigade', phone: '101', category: 'Fire' },
      { label: 'Ambulance', phone: '108', category: 'Medical' },
    ],
    rules: [
      'Quiet hours are observed from 10:30 PM to 6:30 AM.',
      'Visitor vehicles must be parked strictly in designated visitor parking slots.',
      'Monthly maintenance is due by the 10th of each month.',
      'Segregate wet and dry household waste before collection.',
    ],
    createdBy: mainPresident._id,
  });

  await Membership.create({
    userId: mainPresident._id,
    societyId: society._id,
    role: ROLES.MAIN_PRESIDENT,
    status: 'ACTIVE',
    approvedBy: mainPresident._id,
    approvedAt: new Date(),
    isDemo: true,
  });

  // Financial Accounts
  const societyMainAcc = await FinancialAccount.create({
    societyId: society._id,
    name: 'Society Main Operating Account',
    accountType: 'SOCIETY_MAIN',
    openingBalancePaise: 50000000, // Rs 5,00,000
    currentBalancePaise: 50000000,
    bankName: 'State Bank of Demo',
    maskedAccountNumber: 'XXXXXX4521',
    createdBy: mainPresident._id,
  });

  await FinancialAccount.create({
    societyId: society._id,
    name: 'Society Sinking & Reserve Fund',
    accountType: 'SINKING_FUND',
    openingBalancePaise: 120000000,
    currentBalancePaise: 120000000,
    createdBy: mainPresident._id,
  });

  const rule = await MaintenanceRule.create({
    societyId: society._id,
    name: 'Standard Flat-Type Monthly Maintenance',
    ruleType: 'FLAT_TYPE_BASED',
    fixedAmountPaise: 250000,
    ratePerSqFtPaise: 200,
    dueDayOfMonth: 10,
    lateFeePaise: 10000,
    createdBy: mainPresident._id,
  });

  // 3. 4 Wings (A, B, C, D), 4 Wing Presidents, 5 Floors/wing, 4 Flats/floor = 80 Flats
  const wingCodes = ['A', 'B', 'C', 'D'];
  const wings: any[] = [];
  const allFlats: any[] = [];
  const sampleOwners: any[] = [];

  for (let wIdx = 0; wIdx < wingCodes.length; wIdx++) {
    const code = wingCodes[wIdx];
    const wpEmail = `wing${code.toLowerCase()}@greenvalley.demo`;
    const wpUser = await User.create({
      fullName: `Wing ${code} President (Demo)`,
      email: wpEmail,
      phone: `+91-980000010${wIdx + 1}`,
      passwordHash,
      isEmailVerified: true,
      language: wIdx === 0 ? 'gu' : 'en',
    });

    const wing = await Wing.create({
      societyId: society._id,
      name: `Wing ${code}`,
      code,
      totalFloors: 5,
      totalFlats: 20,
      assignedPresidentId: wpUser._id,
      contactEmail: wpEmail,
      contactPhone: wpUser.phone,
      createdBy: mainPresident._id,
    });
    wings.push(wing);

    await Membership.create({
      userId: wpUser._id,
      societyId: society._id,
      wingId: wing._id,
      role: ROLES.WING_PRESIDENT,
      status: 'ACTIVE',
      approvedBy: mainPresident._id,
      approvedAt: new Date(),
      isDemo: true,
    });

    await FinancialAccount.create({
      societyId: society._id,
      wingId: wing._id,
      name: `Wing ${code} Operating Account`,
      accountType: 'WING_OPERATING',
      openingBalancePaise: 10000000,
      currentBalancePaise: 10000000,
      createdBy: mainPresident._id,
    });

    for (let fl = 1; fl <= 5; fl++) {
      const floor = await Floor.create({
        societyId: society._id,
        wingId: wing._id,
        floorNumber: fl,
        label: `Floor ${fl}`,
        createdBy: mainPresident._id,
      });

      for (let u = 1; u <= 4; u++) {
        const flatNumber = `${code}-${fl}0${u}`;
        const flatType = u <= 2 ? '2 BHK' : '3 BHK';
        const isVacant = fl === 5 && u === 4;
        const isRented = !isVacant && u === 4;

        const flat = await Flat.create({
          societyId: society._id,
          wingId: wing._id,
          floorId: floor._id,
          floorNumber: fl,
          flatNumber,
          flatType,
          carpetAreaSqFt: flatType === '2 BHK' ? 1100 : 1450,
          occupancyStatus: isVacant ? 'Vacant' : isRented ? 'Tenant Occupied' : 'Owner Occupied',
          createdBy: mainPresident._id,
        });

        // Create demo member accounts for the first 2 flats of each wing (and A-101 as primary demo member)
        if (!isVacant && fl === 1 && u <= 2) {
          const memberEmail = flatNumber === 'A-101' ? 'member.a101@greenvalley.demo' : `owner.${flatNumber.toLowerCase()}@greenvalley.demo`;
          const ownerUser = await User.create({
            fullName: `Resident ${flatNumber} (Demo)`,
            email: memberEmail,
            phone: `+91-9811${wIdx}${fl}${u}000`,
            passwordHash,
            isEmailVerified: true,
          });
          await Membership.create({
            userId: ownerUser._id,
            societyId: society._id,
            wingId: wing._id,
            flatId: flat._id,
            role: ROLES.FLAT_MEMBER,
            membershipType: MEMBERSHIP_TYPES.OWNER,
            status: 'ACTIVE',
            approvedBy: wpUser._id,
            approvedAt: new Date(),
            isDemo: true,
          });
          await OwnershipRecord.create({
            societyId: society._id,
            wingId: wing._id,
            flatId: flat._id,
            userId: ownerUser._id,
            startDate: new Date('2020-01-01'),
            isCurrent: true,
            createdBy: mainPresident._id,
          });
          flat.currentOwnerId = ownerUser._id;
          await flat.save();
          sampleOwners.push({ flat, user: ownerUser, wing });

          await FamilyMember.create({
            societyId: society._id,
            wingId: wing._id,
            flatId: flat._id,
            primaryResidentId: ownerUser._id,
            fullName: `Family Member ${flatNumber}`,
            relationship: 'Spouse',
            phone: `+91-9822${wIdx}${fl}${u}000`,
          });
        }

        // Add one demo tenant on A-104
        if (flatNumber === 'A-104') {
          const tenantUser = await User.create({
            fullName: 'Kiran Shah (Demo Tenant A-104)',
            email: 'tenant.a104@greenvalley.demo',
            phone: '+91-9833000104',
            passwordHash,
            isEmailVerified: true,
          });
          await Membership.create({
            userId: tenantUser._id,
            societyId: society._id,
            wingId: wing._id,
            flatId: flat._id,
            role: ROLES.FLAT_MEMBER,
            membershipType: MEMBERSHIP_TYPES.TENANT,
            status: 'ACTIVE',
            approvedBy: wpUser._id,
            approvedAt: new Date(),
            isDemo: true,
          });
          await TenancyRecord.create({
            societyId: society._id,
            wingId: wing._id,
            flatId: flat._id,
            userId: tenantUser._id,
            moveInDate: new Date('2025-06-01'),
            agreementStartDate: new Date('2025-06-01'),
            agreementEndDate: new Date('2027-05-31'),
            isCurrent: true,
          });
          flat.currentTenantId = tenantUser._id;
          await flat.save();
        }

        allFlats.push(flat);
      }
    }
  }

  // 4. 12 Months of Historical Maintenance Invoices, Payments, Income & Expenses
  const now = new Date();
  for (let mOffset = 11; mOffset >= 0; mOffset--) {
    const dt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - mOffset, 10));
    const period = dt.toISOString().slice(0, 7);

    // Invoices for sample flats (plus current month for all 80 flats!)
    const targetFlats = mOffset === 0 ? allFlats : sampleOwners.map((s) => s.flat);
    for (const flat of targetFlats) {
      const amountPaise = flat.flatType === '3 BHK' ? 320000 : 250000;
      const isPaid = mOffset > 1 || (mOffset === 1 && flat.flatNumber !== 'A-101');
      const isOverdue = mOffset === 1 && flat.flatNumber === 'A-101';

      const inv = await MaintenanceInvoice.create({
        societyId: society._id,
        wingId: flat.wingId,
        flatId: flat._id,
        ruleId: rule._id,
        invoiceNumber: `INV-${period.replace('-', '')}-${flat.flatNumber}`,
        invoiceType: 'MONTHLY',
        billingPeriod: period,
        title: `Monthly Maintenance (${period})`,
        breakdown: [{ label: `${flat.flatType} Maintenance`, amountPaise }],
        subtotalPaise: amountPaise,
        totalAmountPaise: amountPaise,
        paidAmountPaise: isPaid ? amountPaise : 0,
        dueDate: dt,
        status: isPaid ? 'Paid' : isOverdue ? 'Overdue' : 'Unpaid',
        isDemo: true,
        createdBy: mainPresident._id,
      });

      if (isPaid && flat.currentOwnerId) {
        await Payment.create({
          societyId: society._id,
          wingId: flat.wingId,
          flatId: flat._id,
          userId: flat.currentOwnerId,
          purpose: 'MAINTENANCE',
          allocations: [{ invoiceId: inv._id, amountPaise }],
          amountPaise,
          paymentMethod: 'UPI',
          provider: 'OFFLINE',
          offlineReferenceNumber: `DEMO-UPI-${period}-${flat.flatNumber}`,
          status: 'VERIFIED',
          verifiedBy: mainPresident._id,
          verifiedAt: dt,
          paidAt: dt,
          receiptNumber: `RCPT-${period.replace('-', '')}-${flat.flatNumber}`,
          isDemo: true,
        });
      }
    }

    // Monthly Income & Expenses across Wings & Common Society
    await IncomeRecord.create({
      societyId: society._id,
      accountId: societyMainAcc._id,
      title: `Monthly Maintenance Pool (${period})`,
      category: 'Maintenance',
      amountPaise: 18500000 + (12 - mOffset) * 250000,
      receivedDate: dt,
      paymentMethod: 'BANK_TRANSFER',
      status: 'RECEIVED',
      isDemo: true,
      createdBy: mainPresident._id,
    });

    const commonCategories: (typeof EXPENSE_CATEGORIES)[number][] = ['Electricity', 'Lift Maintenance', 'Security', 'Cleaning', 'Water Supply'];
    for (let cIdx = 0; cIdx < commonCategories.length; cIdx++) {
      const cat = commonCategories[cIdx];
      const wing = wings[cIdx % wings.length];
      await Expense.create({
        societyId: society._id,
        wingId: cIdx % 2 === 0 ? wing._id : undefined,
        transactionCode: `DEMO-EXP-${period.replace('-', '')}-${cIdx + 1}`,
        title: `${cat} (${period})`,
        category: cat,
        amountPaise: (250000 + cIdx * 110000) + (mOffset === 0 ? 45000 : 0),
        expenseDate: dt,
        description: `Demo monthly ${cat.toLowerCase()} bill for ${period}`,
        paymentMethod: 'BANK_TRANSFER',
        vendorName: `${cat} Services Demo Pvt Ltd`,
        invoiceNumber: `BILL-${period}-${cIdx + 101}`,
        approvalStatus: mOffset === 0 && cIdx === 0 ? 'PENDING_APPROVAL' : 'PAID',
        approvedBy: mainPresident._id,
        approvedAt: dt,
        paidAt: dt,
        isDemo: true,
        createdBy: mainPresident._id,
      });
    }
  }

  // 5. 20 Service Workers
  const workerDocs = [];
  for (let i = 0; i < 20; i++) {
    const cat = WORKER_CATEGORIES[i % WORKER_CATEGORIES.length];
    workerDocs.push({
      societyId: society._id,
      fullName: `${cat} Expert ${i + 1} (Demo)`,
      serviceCategory: cat,
      phone: `+91-9700000${String(i + 10).padStart(3, '0')}`,
      whatsappNumber: `+91-9700000${String(i + 10).padStart(3, '0')}`,
      companyName: `Demo ${cat} Solutions`,
      serviceAreas: ['All Wings'],
      availability: i % 5 === 0 ? 'BUSY' : 'AVAILABLE',
      baseServiceChargePaise: 40000 + (i % 4) * 15000,
      ratingAverage: Number((4.1 + (i % 9) * 0.1).toFixed(1)),
      ratingCount: 8 + i,
      isDemo: true,
      createdBy: mainPresident._id,
    });
  }
  const workers = await Worker.insertMany(workerDocs);

  // 6. Assets
  const assetList = [
    { name: 'Wing A Passenger Lift', assetType: 'Lift', location: 'Wing A Lobby', wingId: wings[0]._id, condition: 'NEEDS_SERVICE', nextServiceDate: new Date(Date.now() - 2 * 86400000) },
    { name: 'Wing B Passenger Lift', assetType: 'Lift', location: 'Wing B Lobby', wingId: wings[1]._id, condition: 'GOOD', nextServiceDate: new Date(Date.now() + 20 * 86400000) },
    { name: 'Main Borewell Pump #1', assetType: 'Water Pump', location: 'Pump House', condition: 'GOOD', nextServiceDate: new Date(Date.now() + 10 * 86400000) },
    { name: '125kVA DG Backup Generator', assetType: 'Generator', location: 'Utility Yard', condition: 'EXCELLENT', nextServiceDate: new Date(Date.now() + 45 * 86400000) },
    { name: 'Main Gate CCTV NVR System', assetType: 'CCTV', location: 'Security Cabin', condition: 'GOOD', nextServiceDate: new Date(Date.now() + 15 * 86400000) },
  ];
  for (const a of assetList) {
    await Asset.create({
      societyId: society._id,
      ...a,
      purchaseCostPaise: 45000000,
      assignedVendorId: workers[0]._id,
      isDemo: true,
      createdBy: mainPresident._id,
    });
  }

  // 7. Sample Complaints & Work Orders
  const primaryMember = sampleOwners[0];
  if (primaryMember) {
    const cmp1 = await Complaint.create({
      societyId: society._id,
      wingId: primaryMember.wing._id,
      flatId: primaryMember.flat._id,
      reportedBy: primaryMember.user._id,
      ticketNumber: 'CMP-DEMO-101',
      title: 'Wing A Lift Leveling Issue on 3rd Floor',
      description: 'Lift jerks slightly when stopping at Floor 3.',
      category: 'Lift Problem',
      priority: 'HIGH',
      visibility: 'WING',
      scopeLevel: 'WING',
      status: 'In Progress',
      assignedWorkerId: workers[2]._id,
      updates: [{ status: 'In Progress', message: 'Lift technician scheduled for inspection', by: mainPresident._id, at: new Date() }],
      isDemo: true,
    });
    await WorkOrder.create({
      societyId: society._id,
      wingId: primaryMember.wing._id,
      complaintId: cmp1._id,
      workerId: workers[2]._id,
      orderNumber: 'WO-DEMO-101',
      title: 'Inspect Wing A Lift Relay',
      description: 'Check floor sensor and door alignment',
      estimatedCostPaise: 250000,
      status: 'Scheduled',
      scheduledDate: new Date(Date.now() + 86400000),
      createdBy: mainPresident._id,
    });
  }

  // 8. Events, Meetings, Polls, Announcements
  await Event.create({
    societyId: society._id,
    scope: 'SOCIETY',
    title: 'Annual Winter Community Gala (Demo)',
    description: 'Cultural performances, kids games, and community dinner at the central lawn.',
    category: 'Cultural',
    startDate: new Date(Date.now() + 7 * 86400000),
    endDate: new Date(Date.now() + 7 * 86400000 + 4 * 3600000),
    venue: 'Central Society Lawn',
    budgetPaise: 5000000,
    contributionAmountPaise: 0,
    isDemo: true,
    createdBy: mainPresident._id,
  });

  await Meeting.create({
    societyId: society._id,
    scope: 'SOCIETY_GENERAL',
    title: 'Quarterly Society AGM & Solar Rooftop Review (Demo)',
    agenda: ['Review Q4 maintenance collection', 'Evaluate solar rooftop quotations', 'Discuss visitor parking rules'],
    scheduledAt: new Date(Date.now() + 5 * 86400000),
    location: 'Society Clubhouse Hall',
    isDemo: true,
    createdBy: mainPresident._id,
  });

  await Poll.create({
    societyId: society._id,
    scope: 'SOCIETY',
    pollKind: 'FORMAL_RESOLUTION',
    title: 'Approve 25kW Common Area Solar Panel Installation (Demo)',
    description: 'Vote on allocating reserve funds for common-area rooftop solar panels.',
    options: [
      { id: 'opt_1', label: 'Approve Proposal' },
      { id: 'opt_2', label: 'Defer to Next Quarter' },
      { id: 'opt_3', label: 'Reject Proposal' },
    ],
    eligibleVoterRule: 'ONE_PER_FLAT',
    startDate: new Date(),
    endDate: new Date(Date.now() + 14 * 86400000),
    isDemo: true,
    createdBy: mainPresident._id,
  });

  await Announcement.create({
    societyId: society._id,
    title: 'Water Tank Cleaning Schedule (Demo)',
    body: 'Overhead water tanks in Wings A & B will be cleaned this Sunday from 11:00 AM to 2:00 PM.',
    category: 'Water Supply',
    priority: 'HIGH',
    targetAudience: 'ALL_SOCIETY',
    isDemo: true,
    createdBy: mainPresident._id,
  });

  // 9. Parking, Vehicles & Amenities
  for (let p = 1; p <= 12; p++) {
    const slotType = p <= 8 ? 'FOUR_WHEELER' : p <= 10 ? 'EV' : 'VISITOR';
    const assignedFlat = p <= 4 && sampleOwners[p - 1] ? sampleOwners[p - 1].flat._id : undefined;
    await ParkingSlot.create({
      societyId: society._id,
      wingId: wings[(p - 1) % 4]._id,
      slotNumber: `P-${String(p).padStart(2, '0')}`,
      zone: p <= 10 ? 'Basement 1' : 'Main Gate Visitor Bay',
      slotType,
      assignedFlatId: assignedFlat,
      status: assignedFlat ? 'ASSIGNED' : 'AVAILABLE',
    });
  }

  if (primaryMember) {
    await Vehicle.create({
      societyId: society._id,
      wingId: primaryMember.wing._id,
      flatId: primaryMember.flat._id,
      ownerUserId: primaryMember.user._id,
      registrationNumber: 'GJ01DEMO101',
      vehicleType: 'FOUR_WHEELER',
      makeModel: 'Hyundai Creta (Demo)',
      color: 'White',
    });
  }

  const clubhouse = await Amenity.create({
    societyId: society._id,
    name: 'Grand Clubhouse & Multipurpose Hall',
    category: 'Clubhouse',
    description: 'Air-conditioned community space for family functions and indoor events.',
    openingHours: '07:00 AM - 10:00 PM',
    capacity: 80,
    hourlyChargePaise: 150000,
  });
  await Amenity.create({
    societyId: society._id,
    name: 'Fitness Gym',
    category: 'Gym',
    description: 'Cardio and strength training facility for society residents.',
    openingHours: '06:00 AM - 09:30 PM',
    capacity: 25,
    hourlyChargePaise: 0,
  });

  if (primaryMember) {
    const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    await AmenityBooking.create({
      societyId: society._id,
      wingId: primaryMember.wing._id,
      flatId: primaryMember.flat._id,
      amenityId: clubhouse._id,
      userId: primaryMember.user._id,
      bookingDate: tomorrow,
      slotKey: '18:00-20:00',
      startTime: new Date(`${tomorrow}T18:00:00+05:30`),
      endTime: new Date(`${tomorrow}T20:00:00+05:30`),
      guestsCount: 25,
      chargePaise: 150000,
      paymentStatus: 'UNPAID',
      status: 'CONFIRMED',
      confirmationCode: 'BK-DEMO-001',
    });
  }

  await Budget.create({
    societyId: society._id,
    financialYear: '2026-2027',
    category: 'Lift Maintenance',
    allocatedAmountPaise: 3000000,
    createdBy: mainPresident._id,
  });

  logger.info('[Seed] Demo dataset created successfully.');
  return { skipped: false, societyId: society._id.toString(), demoPassword };
}

// Execute when run directly via `tsx src/seeds/seed.ts`
const isDirect = process.argv[1]?.includes('seed');
if (isDirect) {
  connectDatabase()
    .then(async () => {
      const result = await runSeed();
      console.log('Seed completed:', JSON.stringify(result, null, 2));
      await disconnectDatabase();
      process.exit(0);
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}
