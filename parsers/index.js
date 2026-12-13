
function parseBooking(textContent) {
  const text = textContent.replace(/\r/g, '');

  // -----------------------------
  // COMMON HELPERS
  // -----------------------------

  const get = (regex, fallback = '') => {
    const match = text.match(regex);
    if (!match) return fallback;

    return (
      match.slice(1).find(value => value !== undefined)?.trim()
      ?? fallback
    );
  };

  const parseAmount = value => {
    if (!value) return null;

    const number = Number(value.replace(/[^\d]/g, ''));

    return Number.isFinite(number) ? number : null;
  };

  const formatDate = (day, month, year) => {
    return `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
  };

  const parseDate = value => {
    if (!value) return '';

    // English: Jan 13, 2027
    let match = value.match(
      /^([A-Za-z]{3})\s+(\d{1,2}),?\s+(\d{4})$/
    );

    if (match) {
      const months = {
        jan: 1, feb: 2, mar: 3, apr: 4,
        may: 5, jun: 6, jul: 7, aug: 8,
        sep: 9, oct: 10, nov: 11, dec: 12
      };

      const [, month, day, year] = match;
      const monthNumber = months[month.toLowerCase()];

      return monthNumber
        ? formatDate(day, monthNumber, year)
        : '';
    }

    // Vietnamese: 13 tháng 1 năm 2027
    match = value.match(
      /(\d{1,2})\s+tháng\s+(\d{1,2})\s+năm\s+(\d{4})/i
    );

    if (match) {
      return formatDate(match[1], match[2], match[3]);
    }

    // Vietnamese numeric: 7/1/2027
    match = value.match(
      /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/
    );

    if (match) {
      return formatDate(match[1], match[2], match[3]);
    }

    return '';
  };

  // -----------------------------
  // OTA DETECTION
  // -----------------------------

  let ota = 'UNKNOWN';

  if (/Reservation ID:|Expedia Group/i.test(text)) {
    ota = 'EXPEDIA';
  } else if (/Mã đặt phòng:|Mã xác nhận chỗ ở:|receiptid:/i.test(text)) {
    ota = 'CTRIP';
  }

  // -----------------------------
  // BOOKING ID
  // -----------------------------

  const bookingId = get(
    /(?:Reservation ID|Mã đặt phòng|Mã đặt chỗ):\s*(\d+)/i
  );

  // -----------------------------
  // GUEST NAME
  // -----------------------------

  const guestName = get(
    /Guest:\s*(.+?)\s+Booked on:|Tên khách:\s*\n?\s*([^\r\n]+)/i
  );

  // -----------------------------
  // ROOM TYPE
  // -----------------------------

  const roomType = get(
    /Room Type Name:\s*([^\r\n]+)|Loại phòng:\s*([^\r\n]+)/i
  );

  // -----------------------------
  // CHECK-IN / CHECK-OUT
  // -----------------------------

  let checkIn = '';
  let checkOut = '';

  // Expedia English
  let dateMatch = text.match(
    /Check-In\s+Check-Out[\s\S]*?\n\s*([A-Za-z]{3}\s+\d{1,2},\s*\d{4})\s+([A-Za-z]{3}\s+\d{1,2},\s*\d{4})/i
  );

  // Expedia Vietnamese
  if (!dateMatch) {
    dateMatch = text.match(
      /Đăng ký vào\s+Thanh toán[\s\S]*?\n\s*(\d{1,2}\s+tháng\s+\d{1,2}\s+năm\s+\d{4})\s+(\d{1,2}\s+tháng\s+\d{1,2}\s+năm\s+\d{4})/i
    );
  }

  // Ctrip
  if (!dateMatch) {
    dateMatch = text.match(
      /Thời gian lưu trú:\s*(\d{1,2}\/\d{1,2}\/\d{4})\s*-\s*(\d{1,2}\/\d{1,2}\/\d{4})/i
    );
  }

  if (dateMatch) {
    checkIn = parseDate(dateMatch[1]);
    checkOut = parseDate(dateMatch[2]);
  }

  // -----------------------------
  // NIGHTS
  // -----------------------------

  let nights = Number(
    get(/Room Nights\s*\n?\s*(\d+)/i) ||
    get(/Số đêm phòng\s*\n?\s*(\d+)/i) ||
    get(/(?:Thời gian lưu trú:)[^\r\n]*\|\s*(\d+)\s*đêm/i)
  ) || 0;

  // Ctrip fallback: calculate from dates
  if (!nights && checkIn && checkOut) {
    const [d1, m1, y1] = checkIn.split('/').map(Number);
    const [d2, m2, y2] = checkOut.split('/').map(Number);

    const start = Date.UTC(y1, m1 - 1, d1);
    const end = Date.UTC(y2, m2 - 1, d2);

    nights = Math.round((end - start) / 86400000);
  }

  // -----------------------------
  // NUMBER OF ROOMS
  // -----------------------------

  const roomCount = get(
    /Giá phòng:\s*(\d+)\s*phòng\s*[×x]\s*\d+\s*đêm/i
  );

  const roomCountByDate = get(
    /Ngày\s+\d{1,2}\s+tháng\s+\d+[^(\r\n]*\((\d+)\s*phòng\)/i
  );

  const numberOfRooms =
    roomCount || roomCountByDate || '1';

  // -----------------------------
  // NET RATE / TOTAL AMOUNT
  // -----------------------------

  const totalAmount = get(
    /Total Booking Amount:\s*([\d,.]+)/i
  ) || get(
    /Tổng số tiền đặt phòng:\s*([\d.,]+)/i
  ) || get(
    /Khoản thanh toán của bạn\s*\n?\s*([\d.,]+)\s*VND/i
  );

  const netRate = get(
    /Amount to Charge Expedia Group:\s*([\d,]+)/i
  ) || get(
    /Số tiền cần tính phí cho Expedia Group:\s*([\d.,]+)/i
  ) || get(
    /Khoản thanh toán của bạn\s*\n?\s*([\d.,]+)\s*VND/i
  );

  const netRateValue = parseAmount(netRate);

  const totalAmountValue = parseAmount(totalAmount);

  const ratePerNight =
    netRateValue !== null && nights > 0
      ? netRateValue / (nights * Number(numberOfRooms))
      : null;

  // -----------------------------
  // SPECIAL REQUESTS
  // -----------------------------

  const specialRequests = get(
    /Special Request\s*\n([\s\S]*?)(?=\nExpedia Flexible Rate:)/i
  ) || get(
    /Yêu cầu đặc biệt\s*\n([\s\S]*?)(?=\n\nChính sách hủy bỏ)/i
  );

  // -----------------------------
  // CUSTOMER NOTES
  // -----------------------------

  const customerNotes = get(
    /(!LAST-MINUTE BOOKING[^\n]*)/i
  ) || get(
    /Ghi chú\s*\n([\s\S]*?)(?=\nThông tin liên hệ của khách)/i
  );

  // -----------------------------
  // OUTPUT
  // -----------------------------

  return [{
    id: 1,
    title: 'Booking Information',
    fields: [
      {
        label: 'Booking ID',
        value: bookingId ? `${ota} ${bookingId}` : ''
      },
      {
        label: 'Guest Name',
        value: guestName
      },
      {
        label: 'Room Type',
        value: roomType
      },
      {
        label: 'Rooms',
        value: numberOfRooms
      },
      {
        label: 'Check-in',
        value: checkIn
      },
      {
        label: 'Check-out',
        value: checkOut
      },
      {
        label: 'Nights',
        value: nights ? `${nights} Nights` : ''
      },
      {
        label: 'Net Rate',
        value: netRateValue !== null
          ? netRateValue.toLocaleString('en-US')
          : ''
      },
      {
        label: 'Rate per night',
        value: ratePerNight !== null
          ? Math.round(ratePerNight).toLocaleString('en-US')
          : ''
      },
      {
        label: 'Special Requests',
        value: specialRequests
      },
      {
        label: 'Customer Notes',
        value: customerNotes
      },
      {
        label: 'Notes',
        value: `CONG NO ${ota}`
      }
    ].filter(field =>
      field.value !== '' && field.value !== null
    )
  }];
}
