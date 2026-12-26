import { jsPDF } from 'jspdf';

function loadLogoAsDataUrl(src = '/carfrndlogo.png') {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || typeof Image === 'undefined') {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        const scale = 3;
        const w = (img.naturalWidth || 200) * scale;
        const h = (img.naturalHeight || 50) * scale;
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        resolve({
          dataUrl: canvas.toDataURL('image/png'),
          aspect: (img.naturalWidth || 200) / Math.max(1, img.naturalHeight || 50),
        });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function formatInr(val) {
  const num = Number(val || 0);
  const fixed = Number.isFinite(num) ? num : 0;
  return `Rs. ${fixed.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatOrderDate(raw) {
  if (!raw) return new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return String(raw);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export async function downloadCarFrndInvoice(order) {
  if (!order) return;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = 210;
  const margin = 16;
  const contentW = pageW - margin * 2;

  const orderId = String(order.orderId || order.order_id || 'CF-ORDER').trim();
  const qty = Math.max(1, Number(order.quantity || 1));
  const totalPrice = Math.max(0, Number(order.totalPrice ?? order.total_price ?? 0));
  const unitPriceRaw = Number(order.unitPrice ?? order.unit_price ?? 0);
  const deliveryFee = Math.max(0, Number(order.deliveryFee ?? order.delivery_fee ?? 0));
  const gstAmount = Math.max(0, Number(order.gstAmount ?? order.gst_amount ?? 0));
  let discountAmount = Math.max(0, Number(order.discountAmount ?? order.discount_amount ?? 0));

  const unitPrice = unitPriceRaw > 0 ? unitPriceRaw : Math.round((totalPrice / qty) * 100) / 100;
  const lineSubtotal = Math.round(unitPrice * qty * 100) / 100;
  if (!discountAmount && lineSubtotal + deliveryFee > totalPrice + 0.5) {
    discountAmount = Math.round((lineSubtotal + deliveryFee - totalPrice) * 100) / 100;
  }

  const serialList = Array.isArray(order.serialNumbers) && order.serialNumbers.length > 0
    ? order.serialNumbers
    : order.primarySerial || order.serialNumber
      ? [order.primarySerial || order.serialNumber]
      : [];
  const serialText = serialList.length ? serialList.join(', ') : 'Assigned at dispatch';
  const isPaid = Boolean(order.paymentId) || String(order.paymentStatus || '').toUpperCase() === 'PAID';
  const formattedDate = formatOrderDate(order.createdAt || order.created_at || order.date);

  // Top magenta brand accent bar
  doc.setFillColor(255, 43, 133);
  doc.rect(0, 0, pageW, 4, 'F');

  // Header: Logo left, Invoice metadata right
  const logoInfo = await loadLogoAsDataUrl('/carfrndlogo.png');
  let y = 16;

  if (logoInfo?.dataUrl) {
    const logoH = 10.5;
    const logoW = Math.min(54, logoH * (logoInfo.aspect || 3.6));
    doc.addImage(logoInfo.dataUrl, 'PNG', margin, y, logoW, logoH);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(255, 43, 133);
    doc.text('TM', margin + logoW + 1, y + 2.5);
  } else {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(20);
    doc.setTextColor(255, 43, 133);
    doc.text('CarFrnd', margin, y + 8);
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text('Smart Vehicle Privacy & Safety Tag Network', margin, y + 15);
  doc.text('Support: support@carfrnd.com  |  carfrnd.com', margin, y + 20);

  // Right header: INVOICE title + Paid pill + metadata
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(19);
  doc.setTextColor(15, 23, 42);
  doc.text('INVOICE', pageW - margin, y + 5, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  if (isPaid) {
    doc.setFillColor(236, 253, 245);
    doc.setDrawColor(167, 243, 208);
    doc.roundedRect(pageW - margin - 20, y + 8, 20, 5.5, 2, 2, 'FD');
    doc.setTextColor(5, 150, 105);
    doc.text('PAID', pageW - margin - 10, y + 12, { align: 'center' });
  } else {
    doc.setFillColor(254, 243, 199);
    doc.setDrawColor(252, 211, 77);
    doc.roundedRect(pageW - margin - 24, y + 8, 24, 5.5, 2, 2, 'FD');
    doc.setTextColor(180, 83, 9);
    doc.text('CONFIRMED', pageW - margin - 12, y + 12, { align: 'center' });
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Invoice No: INV-${orderId}`, pageW - margin, y + 18.5, { align: 'right' });
  doc.text(`Order Date: ${formattedDate}`, pageW - margin, y + 23, { align: 'right' });

  y += 28;
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.35);
  doc.line(margin, y, pageW - margin, y);
  y += 8;

  // Two-column Buyer & Order Details card
  const buyerName = String(order.name || 'Customer').trim();
  const buyerPhone = String(order.phone || '-').trim();
  const buyerEmail = String(order.email || '').trim();
  const buyerAddress = String(order.address || 'Standard Doorstep Shipping').trim();

  const colGap = 8;
  const colW = (contentW - colGap) / 2;
  const addrLines = doc.splitTextToSize(buyerAddress, colW - 10);
  const serialLines = doc.splitTextToSize(`Tags: ${serialText}`, colW - 10);
  const leftH = 22 + (buyerEmail ? 4.5 : 0) + addrLines.length * 4.2;
  const rightH = 22 + (order.paymentId ? 4.5 : 0) + serialLines.length * 4.2;
  const boxH = Math.max(leftH, rightH, 38);

  // Left Card: Bill To / Shipping Address
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, y, colW, boxH, 3, 3, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(255, 43, 133);
  doc.text('BILL TO & SHIPPING ADDRESS', margin + 5, y + 6.5);

  let ly = y + 12;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(buyerName, margin + 5, ly);
  ly += 4.8;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text(`Mobile: +91 ${buyerPhone}`, margin + 5, ly);
  ly += 4.3;

  if (buyerEmail) {
    doc.text(`Email: ${buyerEmail}`, margin + 5, ly);
    ly += 4.3;
  }

  doc.setTextColor(100, 116, 139);
  doc.text(addrLines, margin + 5, ly);

  // Right Card: Order & Tag Reference
  const rightX = margin + colW + colGap;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(rightX, y, colW, boxH, 3, 3, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(255, 43, 133);
  doc.text('ORDER & TAG REFERENCE', rightX + 5, y + 6.5);

  let ry = y + 12;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`Order ID: #${orderId}`, rightX + 5, ry);
  ry += 4.8;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text(`Status: ${String(order.status || 'Confirmed')}`, rightX + 5, ry);
  ry += 4.3;

  if (order.trackingNumber) {
    doc.text(`Tracking ID: ${order.trackingNumber}`, rightX + 5, ry);
    ry += 4.3;
  }
  if (order.vehicleNo) {
    doc.text(`Vehicle Ref: ${String(order.vehicleNo).toUpperCase()}`, rightX + 5, ry);
    ry += 4.3;
  }
  if (order.paymentId) {
    doc.setFontSize(8);
    doc.text(`Payment ID: ${order.paymentId}`, rightX + 5, ry);
    ry += 4.3;
    doc.setFontSize(8.5);
  }
  doc.setTextColor(190, 24, 93);
  doc.text(serialLines, rightX + 5, ry);

  y += boxH + 10;

  // Itemized Summary Table
  doc.setFillColor(15, 23, 42);
  doc.roundedRect(margin, y, contentW, 9, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(255, 255, 255);
  doc.text('ITEM & DESCRIPTION', margin + 5, y + 5.8);
  doc.text('QTY', margin + contentW * 0.61, y + 5.8, { align: 'center' });
  doc.text('UNIT PRICE', margin + contentW * 0.78, y + 5.8, { align: 'right' });
  doc.text('AMOUNT', pageW - margin - 5, y + 5.8, { align: 'right' });

  y += 9;
  const descLines = doc.splitTextToSize(
    `Durable QR windshield decal with masked privacy calling & instant SMS alerts. Assigned Tag(s): ${serialText}`,
    contentW * 0.54
  );
  const rowH = Math.max(20, 11 + descLines.length * 4);

  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(226, 232, 240);
  doc.rect(margin, y, contentW, rowH, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text('CarFrnd Smart Vehicle Contact Tag', margin + 5, y + 6.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(descLines, margin + 5, y + 11.2);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(String(qty), margin + contentW * 0.61, y + 8, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.text(formatInr(unitPrice), margin + contentW * 0.78, y + 8, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.text(formatInr(lineSubtotal), pageW - margin - 5, y + 8, { align: 'right' });

  y += rowH + 8;

  // Totals Summary Box (Right-aligned)
  const sumW = 84;
  const sumX = pageW - margin - sumW;
  let sy = y;

  const drawSumLine = (label, val, color = [51, 65, 85], bold = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(9);
    doc.setTextColor(...color);
    doc.text(label, sumX, sy);
    doc.text(val, pageW - margin, sy, { align: 'right' });
    sy += 6;
  };

  drawSumLine(`Subtotal (${qty} ${qty === 1 ? 'Tag' : 'Tags'})`, formatInr(lineSubtotal));
  if (discountAmount > 0) {
    drawSumLine('Bulk Discount', `- ${formatInr(discountAmount)}`, [5, 150, 105]);
  }
  drawSumLine(
    'Delivery Charges',
    deliveryFee === 0 ? 'FREE' : formatInr(deliveryFee),
    deliveryFee === 0 ? [5, 150, 105] : [51, 65, 85],
    deliveryFee === 0
  );
  if (gstAmount > 0) {
    drawSumLine('GST', formatInr(gstAmount));
  }

  sy += 1;
  doc.setFillColor(255, 240, 246);
  doc.setDrawColor(251, 207, 232);
  doc.roundedRect(sumX - 4, sy - 4, sumW + 4, 12, 2.5, 2.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Total Paid', sumX, sy + 3.5);
  doc.setTextColor(225, 29, 116);
  doc.text(formatInr(totalPrice), pageW - margin - 2, sy + 3.5, { align: 'right' });

  sy += 11;
  if (gstAmount === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text('Final Price • No additional charges', pageW - margin, sy, { align: 'right' });
  }

  // Bottom Activation Info Banner
  const noteY = Math.max(sy + 14, 235);
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, noteY, contentW, 18, 3, 3, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text('How to Activate Your Delivered CarFrnd Tag:', margin + 5, noteY + 6.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(
    'Scan the QR code on your physical sticker or open Activate Tag on carfrnd.com, enter your vehicle details & verify via OTP.',
    margin + 5,
    noteY + 12.2
  );

  // Footer
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, 274, pageW - margin, 274);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(148, 163, 184);
  doc.text('This is a computer-generated CarFrnd receipt/invoice and does not require a physical signature.', pageW / 2, 280, { align: 'center' });
  doc.text('CarFrnd • Thank you for driving safely with smart vehicle privacy.', pageW / 2, 285, { align: 'center' });

  doc.save(`CarFrnd-Invoice-${orderId}.pdf`);
}
