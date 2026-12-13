import PDFDocument from 'pdfkit';
import { formatINR } from '../utils/money.js';

export function buildReceiptPdfBuffer(data: {
  societyName: string;
  societyAddress: string;
  receiptNumber: string;
  paidAt: Date;
  memberName: string;
  wingName?: string;
  flatNumber?: string;
  paymentMethod: string;
  purpose: string;
  amountPaise: number;
  referenceNumber?: string;
  invoices: Array<{ invoiceNumber: string; title: string; amountPaise: number }>;
}): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50, size: 'A4' });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fontSize(20).fillColor('#102a43').text(data.societyName, { align: 'center' });
    doc.fontSize(10).fillColor('#486581').text(data.societyAddress, { align: 'center' });
    doc.moveDown(0.8);
    doc.moveTo(50, doc.y).lineTo(545, doc.y).strokeColor('#cbd5e1').stroke();
    doc.moveDown(0.8);

    doc.fontSize(15).fillColor('#047857').text('OFFICIAL PAYMENT RECEIPT', { align: 'center' });
    doc.moveDown(1);

    doc.fontSize(11).fillColor('#1e293b');
    doc.text(`Receipt No: ${data.receiptNumber}`);
    doc.text(`Date (IST): ${data.paidAt.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}`);
    doc.text(`Received From: ${data.memberName}`);
    if (data.wingName || data.flatNumber) {
      doc.text(`Unit: ${data.wingName || ''} ${data.flatNumber ? `Flat ${data.flatNumber}` : ''}`);
    }
    doc.text(`Purpose: ${data.purpose}`);
    doc.text(`Payment Method: ${data.paymentMethod}`);
    if (data.referenceNumber) {
      doc.text(`Transaction / Ref ID: ${data.referenceNumber}`);
    }
    doc.moveDown(1);

    if (data.invoices.length > 0) {
      doc.fontSize(12).fillColor('#102a43').text('Allocated Invoices:');
      doc.moveDown(0.4);
      doc.fontSize(10).fillColor('#334155');
      for (const inv of data.invoices) {
        doc.text(`- ${inv.invoiceNumber} | ${inv.title} : ${formatINR(inv.amountPaise)}`);
      }
      doc.moveDown(0.8);
    }

    doc.fontSize(14).fillColor('#102a43').text(`Total Paid: ${formatINR(data.amountPaise)}`, { align: 'right' });
    doc.moveDown(2);
    doc.fontSize(9).fillColor('#64748b').text('This is a system-generated receipt from Smart Flat Management System.', {
      align: 'center',
    });

    doc.end();
  });
}

export function buildReportPdfBuffer(title: string, subtitle: string, headers: string[], rows: Array<Array<string | number>>): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 40, size: 'A4' });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fontSize(18).fillColor('#102a43').text(title);
    doc.fontSize(10).fillColor('#486581').text(subtitle);
    doc.text(`Generated: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}`);
    doc.moveDown(1);

    doc.fontSize(10).fillColor('#047857').text(headers.join('  |  '));
    doc.moveTo(40, doc.y + 2).lineTo(555, doc.y + 2).strokeColor('#cbd5e1').stroke();
    doc.moveDown(0.6);

    doc.fontSize(9).fillColor('#1e293b');
    for (const row of rows.slice(0, 200)) {
      doc.text(row.map((c) => String(c ?? '')).join('  |  '));
      doc.moveDown(0.2);
    }

    doc.end();
  });
}
