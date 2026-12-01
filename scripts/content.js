function extractGmailEmail() {
  // Subject
  const subject =
    document.querySelector('h2.hP')?.innerText || '';

  // Sender
  const senderElement =
    document.querySelector('.gD[email]');

  const sender = {
    name: senderElement?.getAttribute('name') || '',
    email: senderElement?.getAttribute('email') || ''
  };

  // Recipient
  const recipientElements =
    document.querySelectorAll('.g2[email]');

  const recipients = [...recipientElements].map(el => ({
    name: el.getAttribute('name') || '',
    email: el.getAttribute('email') || ''
  }));

  // Email body
  const bodyElement =
    document.querySelector('.a3s');

  const body = bodyElement?.innerText || '';

  return {
    provider: 'gmail',
    sender,
    recipients,
    subject,
    body
  };
}

function extractEmail() {
  const host = location.hostname;

  if (host === 'mail.google.com') {
    return extractGmailEmail();
  }

  return null;
}

chrome.runtime.onMessage.addListener(
  (message, sender, sendResponse) => {
    if (message.type === 'EXTRACT_EMAIL') {
      sendResponse(extractEmail());
    }
  }
);
