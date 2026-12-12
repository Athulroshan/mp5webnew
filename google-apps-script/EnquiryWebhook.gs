/**
 * MPSS Custom T-Shirt Studio — Temporary Enquiry Management Backend
 * Google Apps Script Web App:
 *   1. Verifies shared secret token & validates required customer/order fields
 *   2. Appends each enquiry as a new row in Google Sheets (concurrency-safe via LockService)
 *   3. Sends an HTML notification email (with watermarked 4-side design JPGs)
 *
 * SETUP:
 *   1. Open your Google Sheet -> Extensions -> Apps Script
 *   2. Paste this file into Code.gs
 *   3. In Project Settings -> Script Properties, add:
 *        - SHARED_SECRET : same value as GOOGLE_APPS_SCRIPT_SECRET in Vercel / .env.local
 *        - NOTIFY_EMAIL  : destination email address (e.g. yourbusiness@gmail.com)
 *        - SHEET_NAME    : Enquiries (optional, defaults to "Enquiries")
 *   4. Deploy -> New deployment -> Web app:
 *        - Execute as: Me
 *        - Who has access: Anyone
 *   5. Copy the Web App URL into GOOGLE_APPS_SCRIPT_URL in .env.local and Vercel.
 */

function getConfig_() {
  var props = PropertiesService.getScriptProperties();
  return {
    sharedSecret: (props.getProperty('SHARED_SECRET') || '').trim(),
    notifyEmail: (props.getProperty('NOTIFY_EMAIL') || 'v3412045@gmail.com').trim(),
    sheetName: (props.getProperty('SHEET_NAME') || 'Enquiries').trim(),
  };
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function escapeHtml_(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function getOrCreateSheet_(sheetName) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
  }

  if (sheet.getLastRow() === 0) {
    var headers = [
      'Enquiry ID',
      'Submitted At (IST)',
      'Full Name',
      'Email Address',
      'Phone / Mobile',
      'Organisation / School',
      'Order Quantity',
      'Sizes Breakdown',
      'Garment Style',
      'Body Colour',
      'Sleeves Colour',
      'Collar Colour',
      'Design Summary',
      'Additional Notes',
      'Status',
    ];
    sheet.appendRow(headers);

    var headerRange = sheet.getRange(1, 1, 1, headers.length);
    headerRange.setFontWeight('bold');
    headerRange.setBackground('#C8452A');
    headerRange.setFontColor('#FFFFFF');
    sheet.setFrozenRows(1);
  }

  return sheet;
}

function generateEnquiryId_() {
  var now = new Date();
  var datePart = Utilities.formatDate(now, 'Asia/Kolkata', 'yyyyMMdd');
  var randPart = Math.floor(1000 + Math.random() * 9000);
  return 'ENQ-' + datePart + '-' + randPart;
}

function decodeImageBlobs_(designs) {
  var blobs = [];
  if (!designs || typeof designs !== 'object') return blobs;

  var sideKeys = [
    { key: 'front', filename: 'tshirt-front.jpg' },
    { key: 'back', filename: 'tshirt-back.jpg' },
    { key: 'left', filename: 'tshirt-left.jpg' },
    { key: 'right', filename: 'tshirt-right.jpg' },
  ];

  for (var i = 0; i < sideKeys.length; i++) {
    var entry = sideKeys[i];
    var dataUrl = designs[entry.key];
    if (typeof dataUrl === 'string' && dataUrl.indexOf('data:image/') === 0) {
      var commaIdx = dataUrl.indexOf(',');
      if (commaIdx !== -1) {
        var meta = dataUrl.substring(5, commaIdx); // e.g. image/jpeg;base64
        var mimeType = meta.split(';')[0] || 'image/jpeg';
        var base64Data = dataUrl.substring(commaIdx + 1);
        var bytes = Utilities.base64Decode(base64Data);
        blobs.push(Utilities.newBlob(bytes, mimeType, entry.filename));
      }
    }
  }

  return blobs;
}

function buildNotificationEmailHtml_(record) {
  var colorSwatch = function (label, value) {
    return (
      '<div style="display:inline-block;margin-right:14px;">' +
      '<span style="display:inline-block;width:13px;height:13px;border-radius:3px;background-color:' +
      escapeHtml_(record.colorsHex[label] || '#ffffff') +
      ';border:1px solid #D1C5B4;vertical-align:middle;margin-right:5px;"></span>' +
      '<span style="font-size:13px;color:#1F1F1F;">' +
      escapeHtml_(label.charAt(0).toUpperCase() + label.slice(1)) +
      ': <strong>' +
      escapeHtml_(value) +
      '</strong></span></div>'
    );
  };

  return (
    '<!DOCTYPE html><html><body style="margin:0;padding:0;background-color:#FBF3E8;font-family:Arial,Helvetica,sans-serif;color:#1F1F1F;">' +
    '<table width="100%" cellpadding="0" cellspacing="0" style="background-color:#FBF3E8;padding:28px 16px;"><tr><td align="center">' +
    '<table width="100%" cellpadding="0" cellspacing="0" style="max-width:640px;background-color:#FFFFFF;border-radius:18px;border:1px solid #E6D6BD;overflow:hidden;">' +
    '<tr><td style="background-color:#FFFDF9;padding:24px 28px;border-bottom:3px solid #c2410c;">' +
    '<h1 style="margin:0 0 6px 0;color:#c2410c;font-size:22px;font-weight:800;">New Custom T-shirt Design Enquiry</h1>' +
    '<p style="margin:0;font-size:13px;color:#7A746E;">Ref: <strong>' + escapeHtml_(record.enquiryId) + '</strong> &bull; Submitted: <strong>' + escapeHtml_(record.submittedAt) + '</strong></p>' +
    '</td></tr>' +
    '<tr><td style="padding:24px 28px;">' +
    '<h2 style="margin:0 0 10px 0;font-size:14px;text-transform:uppercase;color:#1F1F1F;letter-spacing:0.5px;">Customer Details</h2>' +
    '<table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;background-color:#FAF6F0;border:1px solid #EFE6D8;border-radius:10px;margin-bottom:22px;">' +
    '<tr><td style="padding:9px 14px;width:36%;font-size:13px;color:#7A746E;border-bottom:1px solid #EFE6D8;">Full Name</td><td style="padding:9px 14px;font-size:14px;font-weight:700;border-bottom:1px solid #EFE6D8;">' + escapeHtml_(record.name) + '</td></tr>' +
    '<tr><td style="padding:9px 14px;font-size:13px;color:#7A746E;border-bottom:1px solid #EFE6D8;">Email Address</td><td style="padding:9px 14px;font-size:14px;border-bottom:1px solid #EFE6D8;"><a href="mailto:' + escapeHtml_(record.email) + '" style="color:#c2410c;text-decoration:none;font-weight:600;">' + escapeHtml_(record.email) + '</a></td></tr>' +
    '<tr><td style="padding:9px 14px;font-size:13px;color:#7A746E;border-bottom:1px solid #EFE6D8;">Phone / Mobile</td><td style="padding:9px 14px;font-size:14px;font-weight:600;border-bottom:1px solid #EFE6D8;">' + escapeHtml_(record.phone) + '</td></tr>' +
    '<tr><td style="padding:9px 14px;font-size:13px;color:#7A746E;">Organisation / School</td><td style="padding:9px 14px;font-size:14px;">' + (escapeHtml_(record.organization) || '<em style="color:#A09890;">Not provided</em>') + '</td></tr>' +
    '</table>' +
    '<h2 style="margin:0 0 10px 0;font-size:14px;text-transform:uppercase;color:#1F1F1F;letter-spacing:0.5px;">Product &amp; Order Details</h2>' +
    '<table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;background-color:#FAF6F0;border:1px solid #EFE6D8;border-radius:10px;">' +
    '<tr><td style="padding:9px 14px;width:36%;font-size:13px;color:#7A746E;border-bottom:1px solid #EFE6D8;">Garment Style</td><td style="padding:9px 14px;font-size:14px;font-weight:700;border-bottom:1px solid #EFE6D8;">' + escapeHtml_(record.style) + '</td></tr>' +
    '<tr><td style="padding:9px 14px;font-size:13px;color:#7A746E;border-bottom:1px solid #EFE6D8;">Order Quantity</td><td style="padding:9px 14px;font-size:14px;font-weight:700;color:#c2410c;border-bottom:1px solid #EFE6D8;">' + escapeHtml_(record.quantity) + '</td></tr>' +
    '<tr><td style="padding:9px 14px;font-size:13px;color:#7A746E;border-bottom:1px solid #EFE6D8;">Sizes Breakdown</td><td style="padding:9px 14px;font-size:14px;border-bottom:1px solid #EFE6D8;">' + (escapeHtml_(record.sizes) || '<em style="color:#A09890;">Not specified</em>') + '</td></tr>' +
    '<tr><td style="padding:9px 14px;font-size:13px;color:#7A746E;border-bottom:1px solid #EFE6D8;">Colours Selection</td><td style="padding:9px 14px;border-bottom:1px solid #EFE6D8;">' +
    colorSwatch('body', record.bodyColor) +
    colorSwatch('sleeves', record.sleevesColor) +
    colorSwatch('collar', record.collarColor) +
    '</td></tr>' +
    '<tr><td style="padding:9px 14px;font-size:13px;color:#7A746E;border-bottom:1px solid #EFE6D8;">Custom Design Info</td><td style="padding:9px 14px;font-size:13px;">' + (escapeHtml_(record.designSummary) || 'Standard customization') + '</td></tr>' +
    '<tr><td style="padding:9px 14px;font-size:13px;color:#7A746E;">Additional Notes</td><td style="padding:9px 14px;font-size:13px;white-space:pre-wrap;">' + (escapeHtml_(record.notes) || '<em style="color:#A09890;">None</em>') + '</td></tr>' +
    '</table>' +
    '<p style="margin:18px 0 0 0;font-size:12px;color:#7A746E;">The 4 watermarked T-shirt views (Front, Back, Left Sleeve, Right Sleeve) are attached to this email.</p>' +
    '</td></tr>' +
    '<tr><td style="background-color:#FAF6F0;padding:14px 28px;border-top:1px solid #EFE6D8;text-align:center;">' +
    '<p style="margin:0;font-size:11px;color:#7A746E;">Recorded in Google Sheets ("' + escapeHtml_(record.sheetName) + '") &bull; Reply directly to respond to ' + escapeHtml_(record.name) + '.</p>' +
    '</td></tr>' +
    '</table></td></tr></table></body></html>'
  );
}

function doGet() {
  return jsonResponse_({
    success: true,
    service: 'MPSS Enquiry Webhook',
    status: 'ready',
  });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse_({ success: false, error: 'Missing request payload.' });
    }

    var cfg = getConfig_();
    var payload = JSON.parse(e.postData.contents);

    // 1. Verify shared secret token if configured in Script Properties
    if (cfg.sharedSecret && payload.secret !== cfg.sharedSecret) {
      return jsonResponse_({ success: false, error: 'Unauthorized webhook secret.' });
    }

    // 2. Anti-spam honeypot check
    if (payload.hp) {
      return jsonResponse_({ success: true, enquiryId: 'ignored', message: 'Enquiry received.' });
    }

    // 3. Server-side validation of required fields
    var name = String(payload.name || '').trim();
    var email = String(payload.email || '').trim();
    var phone = String(payload.phone || '').trim();
    var organization = String(payload.organization || '').trim();
    var quantity = String(payload.quantity || '').trim();
    var sizes = String(payload.sizes || '').trim();
    var notes = String(payload.notes || '').trim();
    var style = String(payload.style || 'Round neck').trim();
    var designSummary = String(payload.designSummary || '').trim();

    if (name.length < 2) {
      return jsonResponse_({ success: false, error: 'Full Name is required (min 2 chars).' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return jsonResponse_({ success: false, error: 'A valid Email Address is required.' });
    }
    if (phone.replace(/\D/g, '').length < 7) {
      return jsonResponse_({ success: false, error: 'A valid Phone / Mobile number is required.' });
    }
    if (!quantity) {
      return jsonResponse_({ success: false, error: 'Order Quantity is required.' });
    }

    var colors = payload.colors || {};
    var colorsNames = payload.colorsNames || {};
    var formatColor = function (key) {
      var hex = colors[key] || '#ffffff';
      var cname = colorsNames[key];
      return cname && cname !== hex ? cname + ' (' + hex + ')' : hex;
    };

    var bodyColor = formatColor('body');
    var sleevesColor = formatColor('sleeves');
    var collarColor = formatColor('collar');

    var submittedAt = Utilities.formatDate(
      new Date(),
      'Asia/Kolkata',
      'dd MMM yyyy, hh:mm:ss a z'
    );
    var enquiryId = generateEnquiryId_();

    // 4. Concurrency-safe Google Sheets row insertion + duplicate submissionId guard
    lock.waitLock(15000);
    var sheet = getOrCreateSheet_(cfg.sheetName);

    // Optional dedup check if submissionId passed
    var submissionId = String(payload.submissionId || '').trim();
    if (submissionId) {
      var cache = CacheService.getScriptCache();
      var cachedRef = cache.get('sub_' + submissionId);
      if (cachedRef) {
        lock.releaseLock();
        return jsonResponse_({
          success: false,
          duplicate: true,
          error: 'Duplicate submission detected (Ref: ' + cachedRef + '). Please wait before submitting again.',
        });
      }
      cache.put('sub_' + submissionId, enquiryId, 120);
    }

    sheet.appendRow([
      enquiryId,
      submittedAt,
      name,
      email,
      phone,
      organization || '-',
      quantity,
      sizes || '-',
      style,
      bodyColor,
      sleevesColor,
      collarColor,
      designSummary || '-',
      notes || '-',
      'New',
    ]);
    var rowNumber = sheet.getLastRow();
    lock.releaseLock();

    // 5. Send Email Notification (including attached watermarked JPGs)
    var attachments = decodeImageBlobs_(payload.designs);
    var htmlBody = buildNotificationEmailHtml_({
      enquiryId: enquiryId,
      submittedAt: submittedAt,
      name: name,
      email: email,
      phone: phone,
      organization: organization,
      quantity: quantity,
      sizes: sizes,
      style: style,
      bodyColor: bodyColor,
      sleevesColor: sleevesColor,
      collarColor: collarColor,
      colorsHex: colors,
      designSummary: designSummary,
      notes: notes,
      sheetName: cfg.sheetName,
    });

    try {
      MailApp.sendEmail({
        to: cfg.notifyEmail,
        replyTo: email,
        subject: 'New Custom T-shirt Design Enquiry – ' + name + ' [' + enquiryId + ']',
        htmlBody: htmlBody,
        attachments: attachments,
      });
    } catch (mailErr) {
      sheet.getRange(rowNumber, 15).setValue('Sheet Saved / Email Error');
      return jsonResponse_({
        success: false,
        error: 'Enquiry saved to sheet, but email notification failed: ' + mailErr.message,
      });
    }

    return jsonResponse_({
      success: true,
      enquiryId: enquiryId,
      submittedAt: submittedAt,
      rowNumber: rowNumber,
      message: 'Enquiry stored in Google Sheets and email notification sent.',
    });
  } catch (err) {
    try {
      lock.releaseLock();
    } catch (e2) {}
    return jsonResponse_({
      success: false,
      error: err && err.message ? err.message : 'Apps Script processing error.',
    });
  }
}
