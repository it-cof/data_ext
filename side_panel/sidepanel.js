let sampleData = [];
let pickupMode = true;
let pickupValue = '';
let pickupLabel = '';

document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('btn-start')
    .addEventListener('click', startFetch);
});

const list = document.getElementById('infoList');

document.getElementById('infoList').addEventListener('click', async event => {
  const btn = event.target.closest('button');
  if (!btn) return;

  const item = btn.closest('.info-item');
  if (!item) return;

  const personId = Number(item.dataset.personId);
  const fieldIndex = Number(item.dataset.fieldIndex);

  const person = sampleData.find(p => p.id === personId);
  if (!person) return;

  const field = person.fields[fieldIndex];
  const valueEl = item.querySelector('.info-value');

  if (btn.dataset.action === 'edit') {
    if (!item.classList.contains('editing')) {
      const input = document.createElement('input');
      input.value = field.value;

      valueEl.replaceChildren(input);
      item.classList.add('editing');
      btn.textContent = 'Save';
      input.focus();
    } else {
      const input = valueEl.querySelector('input');
      field.value = input.value;

      valueEl.textContent = field.value;
      valueEl.dataset.value = field.value;

      item.classList.remove('editing');
      btn.textContent = 'Edit';
    }
  } else if (btn.dataset.action === 'copy') {
    try {
      await navigator.clipboard.writeText(field.value);
      btn.textContent = 'Copied!';

      setTimeout(() => btn.textContent = 'Copy', 1200);
    } catch (error) {
      console.error(error);
    }
  }
});

function renderGroups() {
  const list = document.getElementById('infoList');
  list.innerHTML = '';

  sampleData.forEach(person => {
    const group = document.createElement('li');
    group.className = 'info-group';

    const header = document.createElement('div');
    header.className = 'group-header';
    header.textContent = person.title;

    const content = document.createElement('ul');
    content.className = 'group-content';

    person.fields.forEach((field, index) => {
      content.appendChild(
        createItem(field.label, field.value, person.id, index)
      );
    });

    group.append(header, content);
    list.appendChild(group);
  });
}

async function startFetch() {
  const src = document.getElementById('source').value;
  if (!src) {
    alert('Select OTA!');
    return;
  }

  const [tab] = await chrome.tabs.query({
    active: true,
    lastFocusedWindow: true
  });

  if (!tab?.id) {
    alert('Cannot find active tab!');
    return;
  }

  try {
    const emailData = await chrome.tabs.sendMessage(
      tab.id, {
        type: 'EXTRACT_EMAIL'
      }
    );

    if (!emailData) {
      alert('No email found!');
      return;
    }

    renderEmailData(emailData);

  } catch (error) {
    console.error(error);
    alert('Cannot extract email. Please reload Gmail and try again.');
  }
}

function renderEmailData(data) {
  const src = document.getElementById('source').value;
  console.log(data);

  switch (src) {
    case "agd":
      sampleData = fromAgd(data.body);
      break;
    case "exp":
      sampleData = fromExp(data.body);
      break;
    case "trip":
      sampleData = fromTrip(data.body);
      break;
    default:
      break;
  }
  renderGroups(sampleData);
}

function checkOta() {

}

function fromAgd(textContent) {
  const content = textContent
    .replace(/\r/g, '')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ');

  function getMatch(regex, group = 1) {
    const match = content.match(regex);
    return match ? match[group].trim() : '';
  }

  // Booking ID
  const bookingId = getMatch(
    /Booking ID\s*(?:Mã số đặt phòng)?\s*([0-9]{6,})/i
  );

  // Guest name
  const firstName = getMatch(
    /Customer First Name\s*Tên Khách Hàng\s*([^\n]+)/i
  );

  const lastName = getMatch(
    /Customer Last Name\s*Họ Khách Hàng\s*([^\n]+)/i
  );

  const guestName = `${firstName} ${lastName}`.trim();

  // Room type and number of rooms
  const roomMatch = content.match(
    /Room Type\s*[\s\S]*?No\. of Rooms[\s\S]*?Occupancy[\s\S]*?No\. of Extra Bed[\s\S]*?\n\s*([^\n]+?)\s+(\d+)\s+(\d+\s+Adults?)/i
  );

  const roomType = roomMatch ? roomMatch[1].trim() : '';
  const numberOfRooms = roomMatch ? Number(roomMatch[2]) : null;
  const occupancy = roomMatch ? roomMatch[3].trim() : '';

  // Check-in / Check-out
  const checkIn = getMatch(
    /Check-in\s*Nhận phòng\s*([^\n]+)/i
  );

  const checkOut = getMatch(
    /Check-out\s*Trả phòng\s*([^\n]+)/i
  );

  const nights = calculateNights(
    checkIn,
    checkOut
  );

  // Net rate: find the price after Net rate label
  const netRateMatch = content.match(
    /Net rate\s*\(incl\.\s*taxes\s*&\s*fees\)[\s\S]{0,150}?VND\s*([\d,]+(?:\.\d{2})?)/i
  );

  const netRate = netRateMatch ?
    Number(netRateMatch[1].replace(/,/g, '')) :
    null;
  const ratePerNight = netRate / nights / numberOfRooms;

  // Special requests
  const specialRequests = getMatch(
    /Special Requests\s*Yêu cầu đặc biệt[\s\S]*?\)\s*\n\s*([^\n]+)/i
  );

  // Customer notes
  const customerNotes = getMatch(
    /Customer Notes\s*Ghi chú của khách\s*\n([\s\S]*?)(?=\nNHÂN VIÊN KHÁCH SẠN CHÚ Ý|\nHotline khách sạn|$)/i
  );

  return [{
    id: 1,
    title: 'Booking Information',
    fields: [{
      label: 'Booking ID',
      value: `AGODA ${bookingId}`
    }, {
      label: 'Guest Name',
      value: guestName
    }, {
      label: 'Room Type',
      value: roomType
    }, {
      label: 'Rooms',
      value: numberOfRooms
    }, {
      label: 'Occupancy',
      value: occupancy
    }, {
      label: 'Check-in',
      value: checkIn
    }, {
      label: 'Check-out',
      value: checkOut
    }, {
      label: 'Nights',
      value: nights !== null ? `${nights} Nights` : ''
    }, {
      label: 'Net Rate',
      value: netRate !== null ?
        `${netRate.toLocaleString('en-US')}` : ''
    }, {
      label: 'Rate per night',
      value: ratePerNight !== null ?
        `${ratePerNight.toLocaleString('en-US')}` : ''
    }, {
      label: 'Special Requests',
      value: specialRequests
    }, {
      label: 'Customer Notes',
      value: customerNotes
    }, {
      label: "Note",
      value: "cong no agoda"
    }].filter(field =>
      field.value !== '' && field.value !== null
    )
  }];
}

function fromExp(textContent) {
  const text = textContent.replace(/\r/g, '');

  const get = (regex, fallback = '') => {
    const match = text.match(regex);
    return match ? match[1].trim() : fallback;
  };

  const bookingId = get(/Reservation ID:\s*(\d+)/);
  const guestName = get(/Guest:\s*(.+?)\s+Booked on:/);
  const roomType = get(/Room Type Name:\s*(.+)/);

  const match = text.match(
    /Check-In\s+Check-Out[\s\S]*?\n([A-Za-z]{3}\s+\d{1,2},\s+\d{4})\s+([A-Za-z]{3}\s+\d{1,2},\s+\d{4})\s+(\d+)\s+(\d+)\s+(\d+)/
  );

  const checkIn = match?.[1] || '';
  const checkOut = match?.[2] || '';
  const nights = match?.[5] || '';

  const totalAmount = get(/Total Booking Amount:\s*([\d,]+)\s*VND/);
  const netRate = get(/Amount to Charge Expedia Group:\s*([\d,]+)\s*VND/);

  const specialRequests = get(/Special Request\s*\n([\s\S]*?)(?=\nExpedia Flexible Rate:)/);

  const customerNotes = get(/(!LAST-MINUTE BOOKING[^\n]*)/);

  const numberOfRooms = '1';

  const parseAmount = value => {
    const number = value.replace(/,/g, '');
    return number ? Number(number) : null;
  };

  const netRateValue = parseAmount(netRate);
  const ratePerNight = netRateValue !== null && nights !== null && nights > 0 ? netRateValue / nights : null;

  return [{
    id: 1,
    title: 'Booking Information',
    fields: [{
      label: 'Booking ID',
      value: `EXPEDIA ${bookingId}`
    }, {
      label: 'Guest Name',
      value: guestName
    }, {
      label: 'Room Type',
      value: roomType
    }, {
      label: 'Rooms',
      value: numberOfRooms
    }, {
      label: 'Check-in',
      value: checkIn
    }, {
      label: 'Check-out',
      value: checkOut
    }, {
      label: 'Nights',
      value: nights !== null ? `${nights} Nights` : ''
    }, {
      label: 'Net Rate',
      value: netRateValue !== null ?
        netRateValue.toLocaleString('en-US') : ''
    }, {
      label: 'Rate per night',
      value: ratePerNight !== null ?
        ratePerNight.toLocaleString('en-US') : ''
    }, {
      label: 'Special Requests',
      value: specialRequests.trim()
    }, {
      label: 'Customer Notes',
      value: customerNotes
    }, {
      label: 'Notes',
      value: 'CONG NO EXPEDIA'
    }].filter(field =>
      field.value !== '' && field.value !== null
    )
  }];
}

function fromTrip(textContent) {
  const text = textContent.replace(/\r/g, '');

  const get = (regex, fallback = '') => {
    const match = text.match(regex);
    return match ? match[1].trim() : fallback;
  };

  const bookingId = get(/Reservation no\.\s*(\d+)/);

  const guestName = get(/Guest Name:\s*\n([^\n]+)/);

  const roomType = get(/Room Type:\s*([^|\n]+)/);

  const numberOfRooms = get(/Room Type:[^\n]*?\|\s*(\d+)\s*room\(s\)/);

  const checkIn = get(
    /Staying period:\s*([A-Za-z]{3}\s+\d{1,2},\s+\d{4})/
  );

  const checkOut = get(
    /Staying period:\s*[A-Za-z]{3}\s+\d{1,2},\s+\d{4}\s*-\s*([A-Za-z]{3}\s+\d{1,2},\s+\d{4})/
  );

  const nights = get(
    /Staying period:[^\n]*?\|\s*(\d+)\s*night\(s\)/i
  );

  const netRate = get(/Your payout\s*VND([\d,.]+)/);

  const specialRequests = get(
    /Other requests:\s*\n\s*([^\n]+)/
  );

  const customerNotes = get(
    /\n\d+\s*\n(This is a prepaid reservation[^\n]*)/
  );

  const nightsValue = nights ? Number(nights) : null;

  const netRateValue = netRate ?
    Number(netRate.replace(/,/g, '')) :
    null;

  const ratePerNight =
    netRateValue !== null && nightsValue > 0 ?
    netRateValue / nightsValue / numberOfRooms :
    null;

  return [{
    id: 1,
    title: 'Booking Information',
    fields: [{
      label: 'Booking ID',
      value: `CTRIP ${bookingId}`
    }, {
      label: 'Guest Name',
      value: guestName
    }, {
      label: 'Room Type',
      value: roomType
    }, {
      label: 'Rooms',
      value: numberOfRooms
    }, {
      label: 'Check-in',
      value: checkIn
    }, {
      label: 'Check-out',
      value: checkOut
    }, {
      label: 'Nights',
      value: nights !== null ? `${nights} Nights` : ''
    }, {
      label: 'Net Rate',
      value: netRateValue !== null ?
        netRateValue.toLocaleString('en-US') : ''
    }, {
      label: 'Rate per night',
      value: ratePerNight !== null ?
        ratePerNight.toLocaleString('en-US') : ''
    }, {
      label: 'Special Requests',
      value: specialRequests.trim()
    }, {
      label: 'Customer Notes',
      value: customerNotes
    }, {
      label: 'Notes',
      value: 'CONG NO CTRIP'
    }].filter(field =>
      field.value !== '' && field.value !== null
    )
  }];
}

function parseDate(value) {
  // Hỗ trợ: 5-Dec-2026 hoặc 5-12-2026
  const match = value.match(
    /(\d{1,2})[-/ ]([A-Za-z]{3}|\d{1,2})[-/ ](\d{4})/
  );

  if (!match) return null;

  const day = Number(match[1]);
  const year = Number(match[3]);

  const months = {
    jan: 0,
    feb: 1,
    mar: 2,
    apr: 3,
    may: 4,
    jun: 5,
    jul: 6,
    aug: 7,
    sep: 8,
    oct: 9,
    nov: 10,
    dec: 11
  };

  const month = isNaN(Number(match[2])) ?
    months[match[2].toLowerCase()] :
    Number(match[2]) - 1;

  if (month === undefined) return null;

  const date = new Date(Date.UTC(year, month, day));

  // Kiểm tra ngày hợp lệ
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month ||
    date.getUTCDate() !== day
  ) return null;

  return date;
}

function calculateNights(checkIn, checkOut) {
  const start = parseDate(checkIn);
  const end = parseDate(checkOut);

  if (!start || !end || end <= start) return null;

  return (end - start) / (1000 * 60 * 60 * 24);
}

function createItem(label, value, personId, fieldIndex) {
  const li = document.createElement('li');

  li.className = 'info-item';
  li.dataset.personId = personId;
  li.dataset.fieldIndex = fieldIndex;

  const labelEl = document.createElement('span');
  labelEl.className = 'info-label';
  labelEl.textContent = label;

  const valueEl = document.createElement('span');
  valueEl.className = 'info-value';
  valueEl.textContent = value;
  valueEl.dataset.value = value;

  valueEl.title = 'Click to copy';
  valueEl.addEventListener('click', async () => {
    if (valueEl.querySelector('input, textarea')) return;
    pickupValue = valueEl.dataset.value;
    pickupLabel = label;
    try {
      await navigator.clipboard.writeText(valueEl.dataset.value);

      const originalTitle = valueEl.title;
      valueEl.title = 'Copied!';
      valueEl.classList.add('copied');

      setTimeout(() => {
        valueEl.classList.remove('copied');
        valueEl.title = originalTitle;
      }, 1000);

    } catch (error) {
      console.error('Copy failed:', error);
    }
  });

  // Các nút chức năng
  const actions = document.createElement('div');
  actions.className = 'actions';

  const editBtn = document.createElement('button');
  editBtn.className = 'btn-edit';
  editBtn.dataset.action = 'edit';
  editBtn.textContent = 'Edit';

  actions.append(editBtn);

  li.append(labelEl, valueEl, actions);

  return li;
}

function editItem(btn) {
  const item = btn.closest('.info-item');
  const valSpan = item.querySelector('.info-value');
  const current = valSpan.dataset.value;

  if (item.classList.contains('editing')) {
    // Lưu lại
    const input = valSpan.querySelector('input');
    if (input) {
      valSpan.dataset.value = input.value;
      valSpan.textContent = input.value;
    }
    item.classList.remove('editing');
    btn.textContent = 'Edit';
  } else {
    // Vào chế độ edit
    valSpan.innerHTML = `<input type="text" value="${current}">`;
    item.classList.add('editing');
    btn.textContent = 'Save';
    valSpan.querySelector('input').focus();
  }
}

function copyItem(btn) {
  const val = btn.closest('.info-item').querySelector('.info-value').dataset.value;
  navigator.clipboard.writeText(val).then(() => {
    btn.textContent = '✓';
    setTimeout(() => btn.textContent = 'Copy', 1200);
  });
}